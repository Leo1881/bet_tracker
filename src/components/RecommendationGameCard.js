import CardBettingHistory from "./CardBettingHistory";
import {topTeamKey} from "../services/topTeamsReportService";
import {sampleLabel} from "../services/recommendationEvidenceService";
import {isTicketReady, ticketReadinessReasons} from "../services/finalSelectionService";
import React from "react";
import ForebetReview from "./ForebetReview";
import AiSecondOpinion from "./AiSecondOpinion";

import {explainPick, formRecord, rankingNote} from "./pickExplanation";
import "./recommendationCard.css";

function FormSummary({name, record}) {
  const {wins, draws, losses, total} = record;
  return <div className="pick-form">
    <strong>{name}</strong>
    {total ? <div>
      <span>{wins}W</span><span>{draws}D</span><span>{losses}L</span>
    </div> : <small>Form unavailable</small>}
  </div>;
}

const metric = v => v == null || !Number.isFinite(Number(v)) ? 'Unavailable' : Number(v).toFixed(1)+'%';

function LeagueNote({card}) {
  const record = card?.leagueMarket;
  if (!record?.warning && !record?.bonus) return null;
  const {key, total, wins, drawLosses, bonus} = record;
  const losses = total - wins;
  return <div className="pick-note" data-league={bonus ? "bonus" : "warning"}>
    <b>{bonus ? "League bonus" : "League warning"} · {key}</b>
    <p>You won {wins} of {total} {key} selections in this competition ({metric(100 * wins / total)}).
      {bonus ? ` +${bonus} ranking points, bringing this pick to ${card.adjustedScore.toFixed(1)}.`
        : drawLosses && ["Home Win", "Away Win", "12"].includes(key)
          ? ` Draws accounted for ${drawLosses} of your ${losses} losses.` : " No score penalty."}</p>
  </div>;
}

function Comparison({candidates, hero}) {
  return <table className="pick-comparison">
    <thead><tr><th>Market</th><th>Score</th><th>Status</th></tr></thead>
    <tbody>{candidates.map((card, i) => {
      const {bet, modelScore} = card.recommendation;
      const chosen = card.type === hero?.type && bet === hero?.recommendation?.bet;
      const status = chosen ? (isTicketReady(card) ? "Recommended" : "Review only")
        : card.stakeEligible ? (isTicketReady(card) ? "Eligible" : "Review only")
        : modelScore < (card.minimumScore ?? 70) ? "Below minimum" : "Rejected";
      return <tr key={i} data-status={status}>
        <td>{bet || card.type}
          {card.leagueMarket?.warning && <small className="league-warning"> · League warning · {card.leagueMarket.wins}/{card.leagueMarket.total} won</small>}
        </td><td>{Number.isFinite(modelScore) ? modelScore.toFixed(1) : "—"}
          {card.leagueMarket?.bonus > 0 && <small className="league-bonus"> +3 league</small>}
        </td><td>{status}</td>
      </tr>;
    })}</tbody>
  </table>;
}

const FormLetters = ({ letters }) => {
  const list = Array.isArray(letters) ? letters : [];
  if (!list.length) {
    return <span className="text-gray-500">—</span>;
  }
  return (
    <span className="inline-flex gap-0.5">
      {list.map((L, i) => {
        const c = String(L).toUpperCase();
        const color =
          c === "W"
            ? "bg-emerald-500/30 text-emerald-200"
            : c === "D"
              ? "bg-white/10 text-gray-300"
              : c === "L"
                ? "bg-rose-500/30 text-rose-200"
                : "bg-white/10 text-gray-400";
        return (
          <span
            key={`${c}-${i}`}
            className={`w-5 h-5 inline-flex items-center justify-center rounded text-[10px] font-semibold ${color}`}
          >
            {c}
          </span>
        );
      })}
    </span>
  );
};

const SofaEnrichPanel = ({ sofaEnrich }) => {
  if (!sofaEnrich?.matched) return null;

  const impact = sofaEnrich.impact;
  const h2h = sofaEnrich.h2h;
  const homeForm = sofaEnrich.homeForm?.form || [];
  const awayForm = sofaEnrich.awayForm?.form || [];
  const streaks = sofaEnrich.keyStreaks || [];
  const homeMiss = sofaEnrich.homeMissing || [];
  const awayMiss = sofaEnrich.awayMissing || [];
  const impactNotes = (impact?.note || "")
    .split(" · ")
    .map((s) => s.trim())
    .filter(Boolean);

  const sideLabel = (team) => {
    if (team === "home") return "Home";
    if (team === "away") return "Away";
    if (team === "both") return "Both";
    return team || "";
  };

  const verdictStyles =
    impact?.tier === "caution"
      ? "border-rose-400/40 bg-rose-500/10 text-rose-100"
      : impact?.tier === "support"
        ? "border-emerald-400/40 bg-emerald-500/10 text-emerald-100"
        : "border-teal-400/30 bg-teal-500/10 text-teal-100";

  return (
    <div className="rounded-lg border border-teal-400/25 bg-black/20 px-3 py-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-teal-300 text-[10px] font-semibold uppercase tracking-wide">
          SofaScore context
        </div>
        {impact?.confidenceDelta != null && impact.confidenceDelta !== 0 && (
          <span
            className={`text-[11px] px-2 py-0.5 rounded border ${verdictStyles}`}
          >
            Confidence {impact.confidenceDelta > 0 ? "+" : ""}
            {impact.confidenceDelta}
          </span>
        )}
      </div>

      {(sofaEnrich.sofaHome || sofaEnrich.sofaAway) && (
        <p className="text-xs text-gray-400">
          {sofaEnrich.sofaHome || "Home"} vs {sofaEnrich.sofaAway || "Away"}
          {sofaEnrich.sofaDate ? ` · ${sofaEnrich.sofaDate}` : ""}
          {sofaEnrich.tournament ? ` · ${sofaEnrich.tournament}` : ""}
        </p>
      )}

      {impactNotes.length > 0 && (
        <div className={`rounded-md border px-2.5 py-2 ${verdictStyles}`}>
          <div className="text-[10px] font-semibold uppercase tracking-wide opacity-80 mb-1">
            {impact?.tier === "caution"
              ? "Caution"
              : impact?.tier === "support"
                ? "Supports stake"
                : "Note"}
          </div>
          <ul className="space-y-1 text-xs leading-snug">
            {impactNotes.map((n) => (
              <li key={n}>• {n}</li>
            ))}
          </ul>
        </div>
      )}

      {h2h && (
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-gray-500 mb-1.5">
            Head to head
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-md bg-white/5 border border-white/10 px-2 py-2">
              <div className="text-[10px] text-gray-500">Home wins</div>
              <div className="text-lg font-semibold text-white">{h2h.homeWins}</div>
            </div>
            <div className="rounded-md bg-white/5 border border-white/10 px-2 py-2">
              <div className="text-[10px] text-gray-500">Draws</div>
              <div className="text-lg font-semibold text-white">{h2h.draws}</div>
            </div>
            <div className="rounded-md bg-white/5 border border-white/10 px-2 py-2">
              <div className="text-[10px] text-gray-500">Away wins</div>
              <div className="text-lg font-semibold text-white">{h2h.awayWins}</div>
            </div>
          </div>
        </div>
      )}

      {(homeForm.length > 0 || awayForm.length > 0) && (
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-gray-500 mb-1.5">
            Recent form
            <span className="normal-case font-normal text-gray-600 ml-1">
              (
              {sofaEnrich.formSource === "pregame-form"
                ? "official"
                : "last 5"}
              )
            </span>
          </div>
          <div className="space-y-1.5 text-xs text-gray-300">
            <div className="flex items-center justify-between gap-3">
              <span className="text-gray-500 shrink-0 w-12">Home</span>
              <div className="flex-1 min-w-0 truncate text-gray-400 text-[11px]">
                {sofaEnrich.sofaHome || ""}
              </div>
              <FormLetters letters={homeForm} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-gray-500 shrink-0 w-12">Away</span>
              <div className="flex-1 min-w-0 truncate text-gray-400 text-[11px]">
                {sofaEnrich.sofaAway || ""}
              </div>
              <FormLetters letters={awayForm} />
            </div>
          </div>
        </div>
      )}

      {streaks.length > 0 && (
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-gray-500 mb-1.5">
            Key streaks
          </div>
          <div className="flex flex-wrap gap-1.5">
            {streaks.map((s) => (
              <span
                key={`${s.short}-${s.team}-${s.value}-${s.source}`}
                className="inline-flex items-center gap-1 rounded-md border border-teal-400/25 bg-teal-500/10 px-2 py-1 text-[11px] text-teal-100"
                title={s.name}
              >
                <span className="font-semibold">{s.short}</span>
                <span className="text-teal-200/90">{s.value}</span>
                {s.team ? (
                  <span className="text-teal-200/60">{sideLabel(s.team)}</span>
                ) : null}
              </span>
            ))}
          </div>
        </div>
      )}

      {(homeMiss.length > 0 || awayMiss.length > 0) && (
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-gray-500 mb-1.5">
            Missing / doubtful
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-md bg-white/5 border border-white/10 px-2 py-1.5">
              <div className="text-gray-500 mb-1">Home ({homeMiss.length})</div>
              {homeMiss.length === 0 ? (
                <div className="text-gray-600">None listed</div>
              ) : (
                <ul className="space-y-0.5 text-gray-300">
                  {homeMiss.slice(0, 5).map((p) => (
                    <li key={`h-${p.name}`}>
                      {p.name}
                      {p.description || p.type
                        ? ` — ${p.description || p.type}`
                        : ""}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="rounded-md bg-white/5 border border-white/10 px-2 py-1.5">
              <div className="text-gray-500 mb-1">Away ({awayMiss.length})</div>
              {awayMiss.length === 0 ? (
                <div className="text-gray-600">None listed</div>
              ) : (
                <ul className="space-y-0.5 text-gray-300">
                  {awayMiss.slice(0, 5).map((p) => (
                    <li key={`a-${p.name}`}>
                      {p.name}
                      {p.description || p.type
                        ? ` — ${p.description || p.type}`
                        : ""}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Single recommendation card (stake pick + details + AI).
 */
function RecommendationGameCard({
  onForebet, forebetDisabled, forebetReview,
  badges,
  bettingHistory,
  rec,
  recKey,
  expanded,
  onToggleExpanded,
  filterTicketReady = false,
  aiResult,
  aiError,
  aiLoading,
  onFetchAi,
  onTicket = false,
  ticketBadge = false,
  borderClass = "border-white/10",
  sofaEnrich = null,
}) {
  const hero = rec.bestBet || rec.primary;
  const candidates = rec.candidates || [rec.primary,rec.secondary,rec.tertiary].filter(Boolean);
  const reviews = candidates.filter(card => card.recommendation?.cupReview);
  const [reviewed] = reviews;
  const review = reviewed?.recommendation.cupReview;
  const form = rec.recentFormData;
  const show = hero?.recommendation?.bet && (!filterTicketReady || isTicketReady(hero));
  const explanation = show ? explainPick(rec, hero, candidates) : null;
  const avoid = hero?.recommendation?.bet === "AVOID";
  const ready = isTicketReady(hero);
  const score = hero?.recommendation?.modelScore ?? rec.confidence ?? hero?.recommendation?.confidence;

  const [technical, setTechnical] = React.useState(false);
  const verdict = rec.proposedBetVerdict;
  const category = verdict?.category || (verdict ? (verdict.agrees ? "Agree" : "Disagree") : "");
  const status = avoid ? "Avoid" : hero?.rankingChange ? "Ranking adjusted" : category;
  const note = avoid ? explanation?.coverNote : explanation && rankingNote(rec, hero, candidates);
  const sections = explanation?.sections || [];
  const evidence = sections.find(([title]) => title === "Supporting evidence")?.[1];
  const label = rec.proposedBetLabel;
  const team = /^(?:win\s*[–-]\s*)?home win$/i.test(label) ? rec.home_team
    : /^(?:win\s*[–-]\s*)?away win$/i.test(label) ? rec.away_team : null;
  const pick = team ? team + " to win" : label || "No pick recorded";
  const comparison = sections[1]?.[1];
  const prefix = "You picked " + label + ". ";
  const detail = comparison?.startsWith(prefix) ? comparison.slice(prefix.length) : comparison;

  return (
    <article className={`pick-card border ${borderClass}`}>
      <header>
        <div>
          <div className="pick-meta">
            {[rec.country, rec.league, rec.team_category, rec.date].filter(Boolean).join(" · ")}
            {(onTicket || ticketBadge) && <strong>✓ On ticket</strong>}
          </div>
          <h4>{rec.match}</h4>
        </div>
        {status && <span className="pick-status" data-verdict={status} title={verdict?.reason}>{status}</span>}
      </header>
      {[rec.home_team, rec.away_team].map((name, side) => {
        const entry = badges?.get(topTeamKey(rec.country, rec.league, name));
        if (!entry) return null;
        const {rank, market, wins, sample, winRate} = entry;
        return <div key={side} className="pick-top-team"
          title="Default Top Teams ranking · Best market across all venues · Settled picks">
          <strong>🏆 {name} #{rank}</strong>
          <span>{market} · <b>{winRate.toFixed(1)}%</b> ({wins}/{sample} picks won)</span>
        </div>;
      })}
      <div className="pick-badges">
            {sofaEnrich && (
              <span
                className={`px-1.5 py-0.5 rounded text-[11px] border ${
                  sofaEnrich.error && !sofaEnrich.matched
                    ? "bg-gray-500/15 border-gray-500/30 text-gray-400"
                    : sofaEnrich.impact?.tier === "caution"
                      ? "bg-rose-500/20 border-rose-400/40 text-rose-200"
                      : sofaEnrich.impact?.tier === "support"
                        ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-200"
                        : (sofaEnrich.homeMissing?.length || 0) +
                              (sofaEnrich.awayMissing?.length || 0) >
                            0
                          ? "bg-rose-500/20 border-rose-400/40 text-rose-200"
                          : "bg-teal-500/15 border-teal-400/40 text-teal-200"
                }`}
                title={
                  sofaEnrich.error ||
                  [
                    sofaEnrich.h2hSummary || sofaEnrich.impact?.h2hLabel,
                    sofaEnrich.formSummary
                      ? `Form: ${sofaEnrich.formSummary}`
                      : null,
                    sofaEnrich.streaksSummary
                      ? `Streaks: ${sofaEnrich.streaksSummary}`
                      : null,
                    sofaEnrich.impact?.note,
                    sofaEnrich.summary,
                    ...(sofaEnrich.homeMissing || []).map(
                      (p) => `Home: ${p.name} (${p.description || p.type})`
                    ),
                    ...(sofaEnrich.awayMissing || []).map(
                      (p) => `Away: ${p.name} (${p.description || p.type})`
                    ),
                  ]
                    .filter(Boolean)
                    .join("\n")
                }
              >
                SofaScore
                {sofaEnrich.matched
                  ? ` · ${[
                      sofaEnrich.h2h
                        ? `H2H ${sofaEnrich.h2h.homeWins}-${sofaEnrich.h2h.draws}-${sofaEnrich.h2h.awayWins}`
                        : null,
                      sofaEnrich.homeForm?.form?.length ||
                      sofaEnrich.awayForm?.form?.length
                        ? "Form"
                        : null,
                      sofaEnrich.keyStreaks?.length
                        ? `${sofaEnrich.keyStreaks.length} streaks`
                        : null,
                      `Out ${sofaEnrich.homeMissing?.length || 0}/${sofaEnrich.awayMissing?.length || 0}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}`
                  : " · no match"}
              </span>
            )}
            {rec.earlySeason && (
              <span
                className="px-1.5 py-0.5 rounded text-[11px] border bg-sky-500/15 border-sky-400/40 text-sky-200"
                title={rec.earlySeason.detail}
              >
                Early season
                {rec.earlySeason.homeGamesPlayed != null ||
                rec.earlySeason.awayGamesPlayed != null
                  ? ` · ${rec.earlySeason.homeGamesPlayed ?? "—"}/${rec.earlySeason.awayGamesPlayed ?? "—"} gp`
                  : ""}
              </span>
            )}
            {rec.blacklistWarning && (
              <span
                className="px-1.5 py-0.5 rounded text-[11px] border bg-red-500/20 border-red-400/50 text-red-200 font-medium"
                title={rec.blacklistWarning.message}
              >
                Blacklisted
                {rec.blacklistWarning.teams?.length
                  ? `: ${rec.blacklistWarning.teams.join(" · ")}`
                  : ""}
              </span>
            )}
            {rec.lossWarning?.isRisky && (
              <span
                className="px-1.5 py-0.5 rounded text-[11px] border bg-red-500/15 border-red-500/30 text-red-300"
                title={rec.lossWarning.message}
              >
                Loss pattern
              </span>
            )}
            {rec.oddsTrapOnBestBet && (
              <span
                className="px-1.5 py-0.5 rounded text-[11px] border bg-amber-500/15 border-amber-500/30 text-amber-300"
                title={rec.bestBet?.oddsTrapWarning?.message}
              >
                Odds trap
              </span>
            )}
            {rec.lossRuleNotes?.length > 0 && (
              <span
                className="px-1.5 py-0.5 rounded text-[11px] border bg-indigo-500/15 border-indigo-400/30 text-indigo-200"
                title={rec.lossRuleNotes.join("\n")}
              >
                Risk warnings
              </span>
            )}
      </div>
      {onForebet && <ForebetReview key={[rec.betId,rec.sourceRow,rec.date,rec.match].join("|")} rec={rec} data={forebetReview} onApply={onForebet} disabled={forebetDisabled} />}
      {explanation && <div className="pick-split">
        <section className="pick-decision" data-state={avoid ? "skip" : ready ? "ready" : "review"}>
          <h6>{avoid ? "Avoid" : ready ? "Engine recommendation" : "Review only · Not ticket eligible"}</h6>
          <h5>{explanation.title}</h5>
          <p>{explanation.meaning}</p>
          {!avoid && <div className="pick-metrics">
            <div>Model score<strong>{Number.isFinite(score) ? score.toFixed(1) : "—"} <small>/ 100</small></strong></div>
            <div>Overall risk<strong data-risk={hero.riskLevel}>{hero.riskLevel || "Unknown"}</strong></div>
          </div>}
          <LeagueNote card={hero} />
          <h6>Your pick</h6>
          <b>{pick}</b>
          {!hero?.leagueMarket?.proposed && <LeagueNote card={candidates.find(card => card.leagueMarket?.proposed && card.leagueMarket.warning)} />}
          {!avoid && category && category !== status && <p>{category}</p>}
          {label && detail && detail !== explanation.meaning && <p>{detail}</p>}
        </section>
        <section className="pick-context">
          {form && <div className="pick-forms">
            <h6>{form.formSource === "previous_season" ? "Previous season form" : "Last five games"}</h6>
            <FormSummary name={rec.home_team || "Home"} record={formRecord(form,"home")} />
            <FormSummary name={rec.away_team || "Away"} record={formRecord(form,"away")} />
          </div>}
          <b>{avoid ? "Why skip it?" : "Why this pick?"}</b>
          <p>{avoid ? sections[0][1] : evidence}</p>
          {review && <div className="pick-note">
            <b>Domestic cup · Tier {review.home} vs Tier {review.away}</b>
            <p>{reviewed.teamForBet} play {review.gap} divisions higher.</p>
            <p>Experimental adjustment · Original → Adjusted</p>
            {reviews.map(({type, recommendation}) => {
              const {original, adjusted, applied} = recommendation.cupReview;
              return <p key={type}><b>{type}</b> {original.toFixed(1)} {applied
                ? `→ ${adjusted.toFixed(1)}`
                : recommendation.totalBets < 3
                  ? "· Unchanged, fewer than three qualifying fixtures"
                  : "· Unchanged, failed another eligibility check"}</p>;
            })}
          </div>}
          {note && <div className="pick-note"><b>{note[0]}</b><p>{note[1]}</p></div>}
          {!note && !avoid && <p>{sections[2][1]}</p>}
        </section>
      </div>}
      {bettingHistory && <CardBettingHistory rec={rec} card={hero} history={bettingHistory} />}
      <div className="pick-footer">
        <span>Scores are not win probabilities.</span>
        <button type="button" aria-expanded={!!expanded} onClick={() => onToggleExpanded(recKey)}>
          Compare picks {expanded ? "↑" : "↓"}
        </button>
        <button type="button" aria-expanded={technical} onClick={() => setTechnical(!technical)}>
          Technical details {technical ? "↑" : "↓"}
        </button>
        {!aiResult && !aiLoading && onFetchAi && <button type="button" onClick={() => onFetchAi(rec)}>AI opinion</button>}
      </div>
      {expanded && <div className="pick-reasons">
        <Comparison candidates={candidates} hero={hero} />
        {explanation && !avoid && <>
          {!hero.rankingChange && <p>{sections[0][1]}</p>}
          {note && <p>{sections[2][1]}</p>}
          {hero.evidenceRisk && <p>Evidence risk · {hero.evidenceRisk}</p>}
        </>}
        {rec.performanceNote && <p>Your past bets in {rec.performanceNote.label} won {(rec.performanceNote.winRate * 100).toFixed(0)}% of the time across all markets.</p>}
        <p>Recommended market odds: {rec.odds ?? "Not captured"}</p>
      </div>}
      <div className="text-white">
        {(aiResult || aiError || aiLoading) && (
          <AiSecondOpinion
            result={aiResult}
            error={aiError}
            loading={aiLoading}
            onFetch={() => onFetchAi(rec)}
          />
        )}

        {technical && (
          <section className="space-y-3 p-4">
            {sofaEnrich?.matched && <SofaEnrichPanel sofaEnrich={sofaEnrich} />}
            <div className="space-y-2">
              <h5 className="text-sm font-semibold text-white">All assessed candidates</h5>
              <p className="text-xs text-gray-400">Model scores are uncalibrated. Market eligibility, final selection and ticket readiness use separate checks.</p>
              {candidates.map((card,i)=>{
                const r=card.recommendation || {};
                const count = r.totalBets ?? r.totalGames ?? 0;
                return <div key={i} className="rounded-lg border border-white/10 p-3 text-xs text-gray-300 space-y-1">
                  <div className="font-semibold text-white">{card.type} · {r.bet}</div>
                  <div>Market {r.eligible ? "eligible" : "ineligible"} · Final selection {card.stakeEligible ? "eligible" : "ineligible"} · Ticket {isTicketReady(card) ? "ready" : "not ready"}</div>
                  <div>Historical fixtures: {count} ({sampleLabel(count)})</div>
                  <div>Evidence source: {r.evidenceSource ?? r.dc12Evidence?.source ?? "Not recorded"}</div>
                  <div>Historical success: {metric(r.historicalSuccessRate ?? r.successRate ?? r.winRate)}</div>
                  <div>Historical Wilson lower bound: {metric(r.wilsonWinRate ?? r.overWilsonRate ?? r.underWilsonRate)}</div>
                  <div>{r.scoreEvidence === "Context-only" ? "Context-only model score (uncalibrated)" : "Model score (uncalibrated)"}: {(r.modelScore ?? r.confidence)?.toFixed(1) ?? "Unavailable"}</div>
                  {r.scoreEvidence === "Context-only"
                    ? <div>This score is based on contextual information without an effective historical component.</div>
                    : r.scoreEvidence && <div>{r.scoreEvidence}</div>}
                  <div>Overall Risk: {card.riskLevel ?? "Unavailable"} · Evidence Risk: {card.evidenceRisk ?? "Unavailable"}</div>
                  {r.dc12Evidence?.composition && <div className="border-t border-white/10 pt-1">
                    <div>Team sample: home {r.dc12Evidence.composition.home}, away {r.dc12Evidence.composition.away}, shared {r.dc12Evidence.composition.shared}, unique {r.dc12Evidence.composition.unique}</div>
                    <div>Home only: {r.dc12Evidence.composition.homeOnly} · Away only: {r.dc12Evidence.composition.awayOnly}</div>
                    <div>{r.dc12Evidence.composition.leagueFallback ? "League fallback sample" : "Team fixture sample"}{r.dc12Evidence.composition.oneSided ? " · One-sided team evidence" : ""}</div>
                  </div>}
                  {r.dc12Evidence?.adjustment && <div className="border-t border-white/10 pt-1">
                    <div className="font-semibold">Draw-risk adjustment</div>
                    {r.dc12Evidence.adjustment.indicators?.map(indicator => <div key={indicator.name}>
                      {indicator.name}: {metric(indicator.rate === null ? null : indicator.rate * 100)}
                      {indicator.sample != null && <> · Sample: {indicator.sample}</>}
                      {" · "}{indicator.role ?? (indicator.qualifies ? "Qualifies for adjustment" : indicator.exclusion)}
                      {indicator.dominant && " · Dominant signal"}
                    </div>)}
                    <div>Initial score: {r.dc12Evidence.adjustment.beforePenalty.toFixed(1)} · Relative draw penalty: {metric(r.dc12Evidence.adjustment.penalty * 100)}</div>
                    <div>After draw adjustment: {r.dc12Evidence.adjustment.afterDrawPenalty?.toFixed(1)} · Competition multiplier: {r.dc12Evidence.adjustment.fallbackMultiplier}</div>
                    <div>Final adjusted score: {r.dc12Evidence.adjustment.afterPenalty.toFixed(1)}</div>
                  </div>}
                  {r.teamStatistics?.map(t => <div key={t.side} className="border-t border-white/10 pt-1">{t.team}: {t.wins}/{t.total} wins · Historical success {metric(t.successRate)} · Historical Wilson lower bound {metric(t.wilsonLowerBound)}</div>)}
                  {card.type==="Over/Under" && r.components && <div className="border-t border-white/10 pt-1">
                    {Object.entries(r.components).map(([k,v])=><div key={k}>{({historical:"History",scoring:"Estimated goals",recentScoring:"Recent scoring",leagueScore:"League scoring"})[k] || k}: {metric(v)} · Effective weight {metric(r.effectiveWeights?.[k]!=null?100*r.effectiveWeights[k]:null)}{r.unavailableReasons?.[k] ? " · "+r.unavailableReasons[k] : ""}</div>)}
                    {r.scoringSamples && <div>Team samples: home {r.scoringSamples.home}, away {r.scoringSamples.away} · Prior dated samples: home {r.scoringSamples.recentHome}, away {r.scoringSamples.recentAway} · Independent league fixtures: {r.leagueSample}</div>}
                    {r.fallbackMultiplier!=null && <div>Evidence multiplier: {r.fallbackMultiplier.toFixed(2)}</div>}
                  </div>}
                  {r.modelComponents?.map((v,i)=><div key={"sw-component-"+i}>{["History","Recent form","Standings"][i]}: {metric(v)} · Weight {metric(r.modelWeights?.[i]!=null?100*r.modelWeights[i]:null)}</div>)}
                  {r.eligible && card.type === "Straight Win" && r.reason && <div>{r.reason}</div>}
                  {r.opponentEvidence && <div>
                    Independent opponent {card.type === "Double Chance" ? "non-wins" : "losses"}: {r.opponentEvidence.hits}/{r.opponentEvidence.total} · Shared excluded: {r.opponentEvidence.shared} · Source: {r.opponentEvidence.source}
                    <div>Calculated within history: {metric(100 * r.opponentEvidence.weight)} · Effective history weight: {metric(100 * r.opponentEvidence.historyWeight)} · Effective overall opponent weight: {metric(100 * r.opponentEvidence.effectiveWeight)}</div>
                    {r.opponentEvidence.total > 0 && r.opponentEvidence.effectiveWeight === 0 && <div>Available opponent evidence is unused in the final model score.</div>}
                  </div>}
                  {(card.evidenceFactors || []).map((factor,j)=><div key={factor.id ?? j} className="text-amber-200">{factor.level === "Diagnostic" ? "Evidence diagnostic" : factor.level + " evidence risk"}: {factor.reason}</div>)}
                  {[
                    ["Market eligibility reasons", card.marketReasons ?? (r.eligible ? [] : (card.eligibilityReasons ?? []).map(reason => ({id: reason, reason})))],
                    ["Final selection rejection reasons", card.selectionRejections ?? []],
                    ["Ticket readiness reasons", ticketReadinessReasons(card)],
                    ["Informational warnings", card.informationalWarnings ?? (card.lossRuleNotes ?? []).map(reason => ({id: reason, reason}))],
                  ].map(([category, items]) => items.length > 0 && <div key={category}>
                    <div className="font-semibold">{category}</div>
                    {items.map(item => <div key={item.id}>{item.reason}</div>)}
                  </div>)}
                  {card.type==="Double Chance" && r.selectionDiagnostics && <div className="border-t border-white/10 pt-1">Eligible candidates: {r.selectionDiagnostics.eligibleCount} · {r.selectionDiagnostics.separationBypassed ? "Ranking separation bypassed: only one candidate meets minimum sample" : r.selectionDiagnostics.rankGap != null ? "Ranking gap: "+r.selectionDiagnostics.rankGap.toFixed(1)+" (minimum "+r.selectionDiagnostics.minimumGap+")" : "No eligible candidates"}</div>}
                  {card.type === "Double Chance" && r.marketRankingScore != null && <div className="border-t border-white/10 pt-1">
                    <div>Ranking score: {r.marketRankingScore.toFixed(1)} · 1X2 odds-implied market support: {metric(r.marketSupport)}</div>
                    {r.selectionReason && !card.eligibilityReasons?.includes(r.selectionReason) && <div>{r.selectionReason}</div>}
                    {r.components?.map((value, index) => <div key={index}>{["History", "Recent form", "Standings"][index]}: {metric(value)} · Weight {metric(100 * r.weights[index])}</div>)}
                  </div>}
                </div>;
              })}
            </div>

            {rec.proposedBetVerdict?.reason &&
              !rec.proposedBetVerdict.agrees && (
                <p className="text-xs text-gray-400 leading-relaxed">
                  {rec.proposedBetVerdict.reason}
                </p>
              )}
            {rec.lossRuleNotes?.length > 0 && (
              <ul className="text-xs text-indigo-200/90 space-y-0.5">
                {rec.lossRuleNotes.map((note) => (
                  <li key={note}>• {note}</li>
                ))}
              </ul>
            )}
            {hero?.oddsPerformance?.message && (
              <p className="text-xs text-gray-400">
                {hero.oddsPerformance.message}
              </p>
            )}
          </section>
        )}
      </div>
    </article>
  );
}

export default RecommendationGameCard;
