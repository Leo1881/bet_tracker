const {projectFixture, isVoid} = require("./fixturePersistence.cjs");
const {parseScoreboardPick, settleScoreboardPick} = require("./recommendationSettlement.cjs");

const markets = ["Straight Win", "Double Chance", "Double Chance 12", "Over/Under", "Unclassified"];
const fields = {
  primary: "primary_recommendation", secondary: "secondary_recommendation",
  tertiary: "tertiary_recommendation", bestBet: "best_bet_recommendation", ai: "ai_pick",
};
const alternatives = ["secondary", "tertiary", "bestBet", "ai"];
const pageSize = 25;

function accuracyFilters({from = "", to = "", market = "", engine = "", page = "1"}) {
  const date = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !value.startsWith("0000-") && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
  if (typeof engine !== "string" || (from !== "" && !date(from)) || (to !== "" && !date(to)) || (from && to && from > to) ||
      (market !== "" && !markets.includes(market)) || typeof page !== "string" ||
      !/^[1-9]\d*$/.test(page) || !Number.isSafeInteger(Number(page))) return null;
  return {from, to, market, engine, page: Number(page)};
}

function finalScore(value) {
  return /^\d+$/.test(String(value ?? "").trim()) && Number.isSafeInteger(Number(value)) ? Number(value) : null;
}

function fixturesFromRows(rows) {
  const fixtures = new Map();
  for (const raw of rows) {
    if (isVoid(raw.actual_result)) continue;
    const row = projectFixture(raw);
    if (!fixtures.has(row.fixture_id)) {
      fixtures.set(row.fixture_id, {row, scores: new Map(), outcomeRecorded: false, ai: new Map()});
    }
    const fixture = fixtures.get(row.fixture_id);
    // The API orders rows by slip record ID. Prefer the first confirmed selection.
    if (String(row.bet_selection ?? "").trim()) {
      const confirmed = value => /^(win|won|loss|lost|lose|home win|away win|draw)$/i.test(String(value ?? "").trim());
      if (!fixture.selection || (!confirmed(fixture.selection.actual_result) && confirmed(row.actual_result))) {
        fixture.selection = row;
      }
    }
    const home = finalScore(row.actual_home_score);
    const away = finalScore(row.actual_away_score);
    if (home !== null && away !== null) fixture.scores.set(`${home}:${away}`, [home, away]);
    fixture.outcomeRecorded ||= Boolean(String(row.actual_result ?? "").trim()) ||
      row.actual_home_score != null || row.actual_away_score != null;
    const ai = String(row.ai_pick ?? "").trim();
    if (row.ai_skip || ai.toLowerCase() === "skip") fixture.ai.set("skip", null);
    else if (ai) fixture.ai.set(ai.toLowerCase(), ai);
  }
  return [...fixtures.values()];
}

const counts = () => ({correct: 0, incorrect: 0, push: 0, pending: 0, unscorable: 0});
const summarize = stats => {
  const total = stats.correct + stats.incorrect;
  return {...stats, total, accuracy: total ? 100 * stats.correct / total : null};
};

function summarizeAvoids(items, settled, recommended) {
  function group(key) {
    const groups = new Map();
    for (const item of items) {
      const name = item[key];
      if (!groups.has(name)) groups.set(name, {name, ...counts()});
      groups.get(name)[item.outcome]++;
    }
    return [...groups.values()].map(summarize).sort((a,b)=>b.correct-a.correct);
  }
  const stats = counts();
  for (const item of items) stats[item.outcome]++;
  return {settled, recommended, avoids: items.length, ...summarize(stats),
    markets: group("market"), engines: group("engine"),
    missed: items.filter(item=>item.outcome==="correct").sort((a,b)=>b.date.localeCompare(a.date))};
}

function assessAvoid(row, selection, score, outcomeRecorded, engine) {
  const label = String(selection?.bet_selection ?? "").trim();
  const pick = parseScoreboardPick(label, row.home_team, row.away_team);
  const market = pick?.market === "Double Chance" && pick.selection
    ? (pick.selection === "home" ? "1X" : "X2")
    : pick?.market === "Double Chance 12" ? "12" : pick?.market ?? "Unknown";
  const outcome = !score && !outcomeRecorded ? "pending" :
    pick ? settleScoreboardPick(pick, score, false) : "unscorable";
  const candidate = pick?.selection && Array.isArray(row.original_candidates) &&
    row.original_candidates.find(c=>{
      const parsed = parseScoreboardPick(c?.recommendation?.bet, row.home_team, row.away_team);
      return parsed?.market === pick.market && parsed.selection === pick.selection && parsed.line === pick.line;
    });
  const reasons = candidate?.eligibilityReasons;
  return {id:row.fixture_id, date:row.date, home:row.home_team, away:row.away_team,
    slip:selection?.bet_id, label, market, engine, score, outcome,
    reason:Array.isArray(reasons) && reasons.length ? reasons.join(" · ") :
      row.primary_reasoning || row.reasoning || "Unavailable"};
}

function buildPredictionAccuracy(rows, filters) {
  const tiers = Object.fromEntries(Object.keys(fields).map(key => [key, {...counts(), byMarket: {}}]));
  const pairs = Object.fromEntries(alternatives.map(key => [key, {
    total: 0, primaryCorrect: 0, alternativeCorrect: 0, alternativeOnly: 0, primaryOnly: 0,
  }]));
  const details = [], avoids = [];
  let settled = 0, recommended = 0;
  const engines = new Set();
  const byEngine = new Map();
  for (const {row, scores, outcomeRecorded, ai, selection} of fixturesFromRows(rows)) {
    const engine = row.engine_version?.trim() || "Legacy / unversioned";
    engines.add(engine);
    if (filters.engine && filters.engine !== engine) continue;
    if ((filters.from && row.date < filters.from) || (filters.to && row.date > filters.to)) continue;
    const score = scores.size === 1 ? scores.values().next().value : null;
    const picks = {};
    for (const [key, field] of Object.entries(fields)) {
      const label = key === "primary" ? row[field] || row.recommendation :
        key === "ai" ? ai.values().next().value : row[field];
      if (key === "ai" && ai.size > 1) {
        picks.ai = {label: "Conflicting saved AI picks", market: "Unclassified", outcome: "unscorable"};
        continue;
      }
      const pick = parseScoreboardPick(label, row.home_team, row.away_team);
      if (!pick) continue;
      picks[key] = {label, market: pick.market, outcome: settleScoreboardPick(pick, score, !outcomeRecorded)};
    }
    // AVOID has no primary market. Apply only the date and engine filters here.
    const avoid = /^avoid\b/i.test(String(row.primary_recommendation || row.recommendation || "").trim());
    if (score && (avoid || picks.primary)) {
      settled++;
      if (!avoid) recommended++;
    }
    if (avoid) avoids.push(assessAvoid(row, selection, score, outcomeRecorded, engine));
    if (filters.market && picks.primary?.market !== filters.market) continue;
    for (const [key, {market, outcome}] of Object.entries(picks)) {
      const tier = tiers[key];
      tier[outcome]++;
      tier.byMarket[market] ??= counts();
      tier.byMarket[market][outcome]++;
    }
    const primary = picks.primary?.outcome;
    if (primary) {
      if (!byEngine.has(engine)) byEngine.set(engine, counts());
      byEngine.get(engine)[primary]++;
    }
    for (const key of alternatives) {
      const alternative = picks[key]?.outcome;
      if (!["correct", "incorrect"].includes(primary) || !["correct", "incorrect"].includes(alternative)) continue;
      const p = primary === "correct";
      const a = alternative === "correct";
      const pair = pairs[key];
      pair.total++;
      pair.primaryCorrect += Number(p);
      pair.alternativeCorrect += Number(a);
      pair.alternativeOnly += Number(a && !p);
      pair.primaryOnly += Number(p && !a);
    }
    if (Object.keys(picks).length) details.push({
      id: row.fixture_id, date: row.date, home: row.home_team, away: row.away_team, score, picks,
    });
  }
  const packed = Object.fromEntries(Object.entries(tiers).map(([key, {byMarket, ...stats}]) => [key, {
    ...summarize(stats),
    byMarket: Object.fromEntries(Object.entries(byMarket).map(([market, values]) => [market, summarize(values)])),
  }]));
  const pages = Math.max(1, Math.ceil(details.length / pageSize));
  const page = Math.min(filters.page, pages);
  details.sort((a, b) => b.date.localeCompare(a.date) || String(a.id).localeCompare(String(b.id)));
  return {
    opportunities: summarizeAvoids(avoids, settled, recommended),
    engines: [...engines].sort().reverse(),
    byEngine: [...byEngine].map(([engine, stats]) => ({engine, ...summarize(stats)}))
      .sort((a, b) => b.engine.localeCompare(a.engine)),
    ...packed, markets, pairs, page, pages, fixtureCount: details.length,
    totalBets: packed.primary.total + packed.secondary.total + packed.tertiary.total,
    fixtures: details.slice((page - 1) * pageSize, page * pageSize),
  };
}

module.exports = {accuracyFilters, buildPredictionAccuracy};
