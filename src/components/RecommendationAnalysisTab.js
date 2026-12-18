import {sourceNames} from "../utils/teamCategory";
import React, { useState, useEffect } from "react";
import { fetchSheetData } from "../utils/fetchSheetData";
import { debugLog } from "../utils/debug";

function avoidOutcome({primary_recommendation, recommendation, bet_selection, actual_result}) {
  const pick = String(primary_recommendation || recommendation || "").trim();
  if (!/^avoid\b/i.test(pick)) return null;
  const result = String(actual_result ?? "").trim().toLowerCase();
  if (String(bet_selection ?? "").trim()) {
    if (["loss", "lost", "lose"].includes(result)) return "loss";
    if (["win", "won"].includes(result)) return "win";
  }
  return "unscored";
}

function isScoredPick(match) {
  return !avoidOutcome(match) && !match.analysis.isPending &&
    asBoolOrNull(match.system_prediction_accurate) !== null;
}

function summarizeBetslip(matches) {
  const summary = {total: matches.length, correct: 0, wrong: 0, pending: 0, unscored: 0,
    avoid: {loss: 0, win: 0, unscored: 0}};
  for (const match of matches) {
    const avoided = avoidOutcome(match);
    if (avoided) summary.avoid[avoided]++;
    else if (match.analysis.isPending) summary.pending++;
    else if (!isScoredPick(match)) summary.unscored++;
    else if (match.analysis.isCorrect) summary.correct++;
    else summary.wrong++;
  }
  return summary;
}

// Flexible lookup for Sheet1 row keys (handles Country, HOME_TEAM, Home Team, etc.)
const getRowVal = (row, ...keys) => {
  if (!row) return "";
  const norm = (s) => String(s).toLowerCase().replace(/\s+/g, "_");
  const keysNorm = keys.map((k) => norm(k));
  const found = Object.keys(row).find((k) => {
    const kN = norm(k);
    return keysNorm.some((keyN) => kN === keyN || kN.includes(keyN) || keyN.includes(kN));
  });
  return found != null ? String(row[found] ?? "").trim() : "";
};

const toComparisonRow = (source) => {
            const row = sourceNames(source);
            let home = getRowVal(row, "HOME_TEAM", "home_team", "Home Team");
            let away = getRowVal(row, "AWAY_TEAM", "away_team", "Away Team");
            // Fallback: parse "Match" or "Game" column like "Coleraine FC vs Portadown FC"
            if ((!home || !away)) {
              const matchCol = getRowVal(row, "Match", "Game", "match", "game");
              const vsMatch = matchCol.match(/^(.+?)\s+vs\s+(.+)$/i);
              if (vsMatch) {
                home = home || vsMatch[1].trim();
                away = away || vsMatch[2].trim();
              }
            }
            return {
              team_category: row.TEAM_CATEGORY,
              date: row.DATE ?? row.date,
              country: getRowVal(row, "COUNTRY", "country", "Country"),
              league: getRowVal(row, "LEAGUE", "league", "League"),
              bet_type: getRowVal(row, "BET_TYPE", "bet_type", "Bet Type"),
              bet_selection: getRowVal(row, "BET_SELECTION", "bet_selection", "Bet Selection"),
              team_included: getRowVal(row, "TEAM_INCLUDED", "team_included", "Team Included"),
              home_team: home,
              away_team: away,
              result: getRowVal(row, "RESULT", "result", "Result", "Win/Loss", "Outcome", "Actual Result", "actual_result"),
              home_score: getRowVal(row, "HOME_SCORE", "home_score", "Home Score"),
              away_score: getRowVal(row, "AWAY_SCORE", "away_score", "Away Score"),
            };
          };

const asBoolOrNull = (v) => {
  if (v === true || v === "true") return true;
  if (v === false || v === "false") return false;
  return null;
};

const tierResultMark = (v) => {
  if (v === true) return "✅";
  if (v === false) return "❌";
  return "—";
};

const RecommendationAnalysisTab = ({
  compareRecommendationsWithResults,
  isComparing,
  comparisonResults,
  setComparisonResults,
}) => {
  const [selectedFilter, setSelectedFilter] = useState("all");
  const [selectedBetslip, setSelectedBetslip] = useState("");
  const [availableBetslips, setAvailableBetslips] = useState([]);
  const [storedResults, setStoredResults] = useState(null);
  const [comparingLocal, setComparingLocal] = useState(false);

  const [bulkProgress, setBulkProgress] = useState(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const handleCompareAll = async () => {
    if (comparingLocal || !availableBetslips.length) return;
    if (!window.confirm("Re-analyze all stored betslips using Sheet1 results?")) return;
    setComparingLocal(true);
    const ids = [...new Set(availableBetslips)];
    const report = { done: 0, count: ids.length, updated: 0, total: 0, skipped: [], failed: [] };
    setBulkProgress({...report});
    try {
      const rows = await fetchSheetData("Sheet1");
      if (!Array.isArray(rows) || !rows.length) throw new Error("Sheet1 returned no rows");
      const norm = v => String(v ?? "").trim().replace(/\s+/g, " ");
      const groups = new Map();
      for (const row of rows) {
        const id = norm(getRowVal(row, "BET_ID", "bet_id"));
        if (!groups.has(id)) groups.set(id, []);
        groups.get(id).push(row);
      }
      for (const id of ids) {
        try {
          const matches = groups.get(norm(id));
          if (!matches?.length) report.skipped.push(id);
          else {
            const response = await fetch("/api/betslip-recommendations/compare", {
              method: "POST", headers: {"Content-Type": "application/json"},
              body: JSON.stringify({bet_id: id, results: matches.map(toComparisonRow)})
            });
            if (!response.ok) throw new Error("HTTP " + response.status);
            const data = await response.json();
            report.updated += Number(data.updated || 0);
            report.total += Number(data.total || 0);
          }
        } catch (error) { report.failed.push(id + ": " + error.message); }
        report.done++;
        setBulkProgress({...report, skipped: [...report.skipped], failed: [...report.failed]});
      }
    } catch (error) {
      report.failed.push(error.message);
      setBulkProgress({...report});
    } finally {
      setComparingLocal(false);
      setRefreshVersion(v => v + 1);
    }
  };

  const handleDeleteBatch = async () => {
    if (!selectedBetslip || comparingLocal) return;
    setComparingLocal(true);
    try {
      const response = await fetch("/api/betslip-recommendations?bet_id=" + encodeURIComponent(selectedBetslip));
      if (!response.ok) throw new Error("Unable to load batches");
      const rows = await response.json();
      const batches = new Map();
      for (const row of rows) if (row.betslip_id) batches.set(row.betslip_id, (batches.get(row.betslip_id) || 0) + 1);
      if (!batches.size) throw new Error("No identifiable upload batches");
      const batch = window.prompt("Enter the exact upload batch ID to delete:\n" + [...batches].map(([id,count]) => id + " (" + count + " records)").join("\n"), batches.size === 1 ? [...batches.keys()][0] : "");
      if (!batch) return;
      if (!batches.has(batch)) throw new Error("Unknown batch ID");
      const count = batches.get(batch);
      if (!window.confirm("Permanently delete " + count + " records from " + selectedBetslip + " / " + batch + "? This cannot be undone.")) return;
      const deletion = await fetch("/api/betslip-recommendations/batch", {method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({bet_id:selectedBetslip,betslip_id:batch,expected_count:count})});
      const result = await deletion.json();
      if (!deletion.ok) throw new Error(result.error || "Deletion failed");
      setStoredResults(null);
      setComparisonResults(null);
      setSelectedBetslip("");
      const ids = await fetch("/api/betslip-recommendations/bet-ids");
      if (ids.ok) setAvailableBetslips(await ids.json());
      alert("Deleted " + result.deleted + " records.");
    } catch (error) { alert(error.message); }
    finally { setComparingLocal(false); }
  };

  // Fetch available betslips from new API (betslip_recommendations)
  useEffect(() => {
    const fetchAvailableBetslips = async () => {
      try {
        const response = await fetch("/api/betslip-recommendations/bet-ids");
        if (response.ok) {
          const betIds = await response.json();
          setAvailableBetslips(Array.isArray(betIds) ? betIds : []);
        }
      } catch (error) {
        console.error("Error fetching available betslips:", error);
      }
    };

    fetchAvailableBetslips();
  }, []);

  // Fetch games for selected betslip from new API (betslip_recommendations)
  useEffect(() => {
    const fetchStoredResults = async () => {
      if (!selectedBetslip) {
        setStoredResults(null);
        return;
      }

      try {
        const response = await fetch(
          `/api/betslip-recommendations?bet_id=${encodeURIComponent(selectedBetslip)}`
        );
        if (response.ok) {
          const recommendations = await response.json();

          // Debug: Log what we got from the database
          debugLog("Fetched recommendations for betslip:", selectedBetslip);
          debugLog("Number of recommendations:", recommendations.length);
          if (recommendations.length > 0) {
            debugLog("First recommendation:", recommendations[0]);
            debugLog(
              "prediction_accurate:",
              recommendations[0].prediction_accurate
            );
            debugLog("actual_result:", recommendations[0].actual_result);
            debugLog("bet_type from API:", recommendations[0].bet_type);
          }

          // Map betslip_recommendations rows to the format expected by the UI
          const matched = (Array.isArray(recommendations) ? recommendations : []).map((rec) => {
            const hasResult = rec.actual_result && String(rec.actual_result).trim() !== "";
            const isPending = !hasResult;
            let isCorrect = false;
            if (hasResult) {
              if (rec.system_prediction_accurate === true || rec.system_prediction_accurate === "true") {
                isCorrect = true;
              } else if (rec.system_prediction_accurate === false || rec.system_prediction_accurate === "false") {
                isCorrect = false;
              } else {
                // Server could not evaluate this pick — leave as not-correct without guessing
                isCorrect = false;
              }
            }
            let failureReason = "";
            const confidenceAnalysis = rec.confidence_breakdown && typeof rec.confidence_breakdown === "object" ? rec.confidence_breakdown : {};
            if (hasResult && asBoolOrNull(rec.system_prediction_accurate) === false && !avoidOutcome(rec) && rec.recommendation) {
              failureReason = `Recommendation: ${rec.recommendation}. Result: ${rec.actual_result}`;
            }
            return {
              bet_id: rec.bet_id,
              game_id: rec.game_id,
              capture_kind: rec.capture_kind,
              date: rec.date,
              home_team: rec.home_team,
              away_team: rec.away_team,
              recommendation: rec.recommendation,
              primary_recommendation: rec.primary_recommendation || rec.recommendation,
              secondary_recommendation: rec.secondary_recommendation,
              tertiary_recommendation: rec.tertiary_recommendation,
              bet_type: rec.bet_type,
              bet_selection: rec.bet_selection,
              confidence_score: rec.confidence_score,
              actual_result: rec.actual_result,
              actual_home_score: rec.actual_home_score,
              actual_away_score: rec.actual_away_score,
              system_primary_correct: asBoolOrNull(rec.system_primary_correct),
              system_secondary_correct: asBoolOrNull(rec.system_secondary_correct),
              system_tertiary_correct: asBoolOrNull(rec.system_tertiary_correct),
              system_prediction_accurate: rec.system_prediction_accurate,
              prediction_accurate: rec.system_prediction_accurate != null ? rec.system_prediction_accurate : rec.prediction_accurate,
              your_bet_won: rec.your_bet_won,
              analysis_type: rec.analysis_type,
              insight: rec.insight,
              analysis: {
                isCorrect,
                isPending,
                failureReason: failureReason || null,
                confidenceAnalysis: typeof confidenceAnalysis === "object" ? confidenceAnalysis : {},
                analysisType: rec.analysis_type || "",
                insight: rec.insight || "",
              },
            };
          });

          const analysis = summarizeBetslip(matched);

          debugLog("Final analysis counts:", analysis);
          debugLog(
            "Sample matches:",
            matched.slice(0, 3).map((m) => ({
              game: `${m.home_team} vs ${m.away_team}`,
              isCorrect: m.analysis.isCorrect,
              isPending: m.analysis.isPending,
              actual_result: m.actual_result,
            }))
          );

          setStoredResults({
            matched: matched,
            unmatched: [],
            analysis: analysis,
          });
        }
      } catch (error) {
        console.error("Error fetching stored results:", error);
      }
    };

    fetchStoredResults();
  }, [selectedBetslip, refreshVersion]);

  const handleCompare = async () => {
    if (!selectedBetslip) return;
    setComparingLocal(true);
    try {
      const sheetRows = await fetchSheetData("Sheet1");
      const norm = (s) => String(s ?? "").trim().replace(/\s+/g, " ");
      const rowsForBet = (sheetRows || []).filter(
        (row) => norm(getRowVal(row, "BET_ID", "bet_id")) === norm(selectedBetslip)
      );
      if (rowsForBet.length === 0) {
        alert(`No rows on Sheet1 with BET_ID "${selectedBetslip}". Add results on Sheet1 first.`);
        setComparingLocal(false);
        return;
      }
      // Debug: log Sheet1 column names and sample of first 3 rows being sent
      if (rowsForBet.length > 0) {
        debugLog("[Compare] Sheet1 column names:", Object.keys(rowsForBet[0]));
        const sample = rowsForBet.slice(0, 3).map((row) => {
          let home = getRowVal(row, "HOME_TEAM", "home_team", "Home Team");
          let away = getRowVal(row, "AWAY_TEAM", "away_team", "Away Team");
          if ((!home || !away)) {
            const matchCol = getRowVal(row, "Match", "Game", "match", "game");
            const vsMatch = matchCol.match(/^(.+?)\s+vs\s+(.+)$/i);
            if (vsMatch) {
              home = home || vsMatch[1].trim();
              away = away || vsMatch[2].trim();
            }
          }
          const result = getRowVal(row, "RESULT", "result", "Result", "Win/Loss", "Outcome", "Actual Result", "actual_result");
          return { home, away, result };
        });
        debugLog("[Compare] First 3 rows payload sample:", JSON.stringify(sample, null, 2));
      }
      const res = await fetch("/api/betslip-recommendations/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bet_id: selectedBetslip,
          results: rowsForBet.map(toComparisonRow),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Compare failed");
      }
      const data = await res.json();
      console.group("%c[Compare] API Response - expand to see debug", "color: #00ff00; font-size: 14px; font-weight: bold");
      debugLog("Updated:", data.updated, "/ Total:", data.total);
      if (data.debug) {
        if (data.debug.matchTrace?.length) {
          console.table(data.debug.matchTrace);
        }
        debugLog("Fallback rows from Sheet1:", data.debug.fallbackRowsSample);
        debugLog("Full debug object:", data.debug);
      } else {
        console.warn("No debug in API response");
      }
      console.groupEnd();
      const d = data.debug || {};
      const hint =
        d.rowsWithResult !== undefined && d.rowsWithResult < rowsForBet.length
          ? `\n\n⚠️ Only ${d.rowsWithResult} of ${rowsForBet.length} Sheet1 rows have a RESULT value. Fill in Win/Loss for all games on Sheet1.`
          : d.rowsWithHomeAway !== undefined && d.rowsWithHomeAway < rowsForBet.length
          ? `\n\n⚠️ Only ${d.rowsWithHomeAway} of ${rowsForBet.length} Sheet1 rows have home/away teams. Check column names (HOME_TEAM, AWAY_TEAM or Match).`
          : rowsForBet.length > 1 && data.updated < data.total
          ? "\n\n⚠️ Open browser console (F12 → Console) and look for [Compare Debug] to see sample keys."
          : "";
      alert(
        `Updated ${data.updated} of ${data.total} games.\n\n` +
        `Sent ${rowsForBet.length} rows from Sheet1 for this betslip.\n` +
        (data.conflicts ? `\n\n${data.conflicts} conflicting result records require review.` : "") + hint
      );

      // Refresh stored results after comparison
      const response = await fetch(
        `/api/betslip-recommendations?bet_id=${encodeURIComponent(selectedBetslip)}`
      );
      if (response.ok) {
        const recommendations = await response.json();

          // Convert stored recommendations to the format expected by the UI
          const matched = recommendations.map((rec) => {
            debugLog(
              `Processing recommendation: ${rec.home_team} vs ${rec.away_team}, actual_result: "${rec.actual_result}"`
            );
            // Determine if the prediction was correct
            let isCorrect = false;
            let isPending = false;

            // Use server-evaluated system_prediction_accurate only; avoid prediction_accurate/analysis_type fallbacks
            const effectiveAccurate = rec.system_prediction_accurate;
            const effectiveAccurateBool =
              effectiveAccurate === true || effectiveAccurate === "true";

            // Check if this is a pending result (no actual_result entered yet)
            if (!rec.actual_result || rec.actual_result.trim() === "") {
              isPending = true;
              isCorrect = false; // Pending results are neither correct nor wrong
              debugLog(
                `Game: ${rec.home_team} vs ${rec.away_team} - PENDING (no actual_result)`
              );
            } else if (effectiveAccurateBool) {
              isCorrect = true;
              isPending = false;
            } else if (
              effectiveAccurate === false ||
              effectiveAccurate === "false"
            ) {
              isCorrect = false;
              isPending = false;
            } else if (rec.actual_result && rec.actual_result.trim() !== "") {
              // Server could not evaluate — do not invent correctness from Win/Loss labels
              isCorrect = false;
              isPending = false;
            }

            // Generate detailed failure analysis
            let failureReason = "";
            let confidenceAnalysis = {};

            if (
              !isPending &&
              asBoolOrNull(rec.system_prediction_accurate) === false &&
              !avoidOutcome(rec)
            ) {
              const betType = rec.bet_type?.toLowerCase() || "";
              const recommendedTeam = rec.recommendation;

              // Basic failure reason based on bet type
              if (betType.includes("win")) {
                failureReason = `Predicted ${recommendedTeam} to win but they lost`;
              } else if (betType.includes("double chance")) {
                failureReason = "Predicted double chance but got loss";
              } else if (
                betType.includes("over/under") ||
                betType.includes("over") ||
                betType.includes("under")
              ) {
                failureReason = `Predicted ${rec.bet_selection} but got loss`;
              } else if (betType.includes("avoid")) {
                failureReason = `Predicted to avoid ${recommendedTeam} but they won`;
              } else {
                failureReason = `Predicted ${rec.bet_selection} but got loss`;
              }

              // Add detailed confidence analysis
              const breakdown = rec.confidence_breakdown || {};

              if (breakdown.team >= 7) {
                confidenceAnalysis.team = {
                  wasHigh: true,
                  issue:
                    "High team confidence but team lost - possibly poor recent form not captured",
                };
              }

              if (breakdown.homeAway >= 7) {
                confidenceAnalysis.homeAway = {
                  wasHigh: true,
                  issue:
                    "High home/away confidence but advantage didn't matter",
                };
              }

              if (breakdown.league >= 7) {
                confidenceAnalysis.league = {
                  wasHigh: true,
                  issue:
                    "High league confidence but league trends didn't apply",
                };
              }

              if (breakdown.odds >= 7) {
                confidenceAnalysis.odds = {
                  wasHigh: true,
                  issue: "High odds confidence but market was wrong",
                };
              }
            }

            return {
              bet_id: rec.bet_id,
              game_id: rec.game_id,
              capture_kind: rec.capture_kind,
              date: rec.date,
              home_team: rec.home_team,
              away_team: rec.away_team,
              recommendation: rec.recommendation,
              primary_recommendation: rec.primary_recommendation,
              secondary_recommendation: rec.secondary_recommendation,
              tertiary_recommendation: rec.tertiary_recommendation,
              bet_type: rec.bet_type,
              bet_selection: rec.bet_selection,
              confidence_score: rec.confidence_score,
              actual_result: rec.actual_result,
              actual_home_score: rec.actual_home_score,
              actual_away_score: rec.actual_away_score,
              system_primary_correct: asBoolOrNull(rec.system_primary_correct),
              system_secondary_correct: asBoolOrNull(rec.system_secondary_correct),
              system_tertiary_correct: asBoolOrNull(rec.system_tertiary_correct),
              system_prediction_accurate: rec.system_prediction_accurate,
              prediction_accurate: rec.system_prediction_accurate != null ? rec.system_prediction_accurate : rec.prediction_accurate,
              your_bet_won: rec.your_bet_won,
              analysis_type: rec.analysis_type,
              insight: rec.insight,
              analysis: {
                isCorrect: isCorrect,
                isPending: isPending,
                failureReason: failureReason || null,
                confidenceAnalysis: confidenceAnalysis,
                analysisType: rec.analysis_type || "",
                insight: rec.insight || "",
              },
            };
          });

          setStoredResults({
            matched: matched,
            unmatched: [],
            analysis: summarizeBetslip(matched),
          });
        }
    } catch (error) {
      console.error("Comparison failed:", error);
      alert(`❌ Error comparing recommendations: ${error.message}`);
    } finally {
      setComparingLocal(false);
    }
  };

  const getFilteredResults = () => {
    // Use stored results if available (for already analyzed betslips)
    const resultsToFilter = storedResults || comparisonResults;

    if (resultsToFilter && resultsToFilter.matched) {
      let filtered = resultsToFilter.matched;

      // Filter by bet ID (original BET_ID from Google Sheets)
      if (selectedBetslip) {
        filtered = filtered.filter((match) => match.bet_id === selectedBetslip);
      }

      // Filter by result type
      if (selectedFilter === "correct") {
        filtered = filtered.filter((match) => isScoredPick(match) && match.analysis.isCorrect);
      } else if (selectedFilter === "wrong") {
        filtered = filtered.filter((match) => isScoredPick(match) && !match.analysis.isCorrect);
      } else if (selectedFilter === "pending") {
        filtered = filtered.filter((match) => match.analysis.isPending && !avoidOutcome(match));
      } else if (selectedFilter === "avoid") {
        filtered = filtered.filter(avoidOutcome);
      }

      return filtered;
    }

    return [];
  };

  const filteredResults = getFilteredResults();

  // Check if the selected betslip has already been analyzed
  const isBetslipAnalyzed = () => {
    if (!selectedBetslip) return false;

    // Check if we have stored results for this betslip AND they have actual results
    if (
      storedResults &&
      storedResults.matched &&
      storedResults.matched.length > 0
    ) {
      // Check if any of the results have actual_result populated (not null)
      const hasActualResults = storedResults.matched.some(
        (match) => match.actual_result && match.actual_result.trim() !== ""
      );
      debugLog(`isBetslipAnalyzed: hasActualResults = ${hasActualResults}`);
      debugLog(`storedResults.matched sample:`, storedResults.matched[0]);
      debugLog(
        `actual_result value:`,
        storedResults.matched[0].actual_result
      );
      debugLog(
        `actual_result type:`,
        typeof storedResults.matched[0].actual_result
      );
      debugLog(
        `actual_result === null:`,
        storedResults.matched[0].actual_result === null
      );

      // Check all records to see which ones have actual_result
      debugLog(`Checking all ${storedResults.matched.length} records:`);
      storedResults.matched.forEach((match, index) => {
        debugLog(
          `Record ${index}: actual_result = "${
            match.actual_result
          }" (type: ${typeof match.actual_result})`
        );
      });

      return hasActualResults;
    }

    // Check if we have comparison results for this betslip
    if (comparisonResults && comparisonResults.matched) {
      return comparisonResults.matched.some(
        (match) => match.bet_id === selectedBetslip
      );
    }

    return false;
  };

  return (
    <div className="tracker-panel">
      <h3 className="tracker-heading mb-4">
        Recommendation Analysis Dashboard
      </h3>

      <div className="text-gray-300 mb-6">
        <p>
          Compare your stored recommendations with actual results to identify
          where your algorithm missed the mark and improve future predictions.
        </p>
      </div>

      {/* Bet Slip Selection */}
      <div className="mb-6">
        <label className="text-white text-sm font-medium mb-2 block">
          Select Bet Slip to Analyze:
        </label>
        <select
          value={selectedBetslip}
          disabled={comparingLocal}
          onChange={(e) => setSelectedBetslip(e.target.value)}
          className="px-3 py-2 rounded-lg bg-white/10 text-white border border-white/20 w-full max-w-md"
        >
          <option value="">Choose a betslip...</option>
          {availableBetslips.map((betId) => (
            <option key={betId} value={betId}>
              {betId}
            </option>
          ))}
        </select>
      </div>

      {/* Comparison Button */}
      <div className="mb-6">
        <button
          onClick={handleCompare}
          disabled={comparingLocal || !selectedBetslip}
          className={`px-6 py-3 rounded-lg font-semibold transition-colors ${
            comparingLocal || !selectedBetslip
              ? "bg-gray-500 text-gray-300 cursor-not-allowed"
              : isBetslipAnalyzed()
              ? "bg-orange-500 text-white hover:bg-orange-600"
              : "bg-blue-500 text-white hover:bg-blue-600"
          }`}
        >
          {comparingLocal
            ? "🔄 Comparing..."
            : !selectedBetslip
            ? "🔍 Select a betslip first"
            : isBetslipAnalyzed()
            ? "🔄 Re-analyze Recommendations"
            : "🔍 Compare Recommendations vs Results"}
        </button>
        <button onClick={handleCompareAll} disabled={comparingLocal || !availableBetslips.length}
          className="ml-3 px-6 py-3 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-50">
          Re-analyze All Betslips
        </button>
        <button onClick={handleDeleteBatch} disabled={comparingLocal || !selectedBetslip} className="ml-3 px-4 py-3 rounded-lg bg-red-700 text-white disabled:opacity-50">Delete Upload Batch</button>
        {bulkProgress && (
          <div className="mt-3 text-sm text-gray-300" role="status">
            <p>Processed {bulkProgress.done} of {bulkProgress.count} betslips. Updated {bulkProgress.updated} of {bulkProgress.total} recommendations in successful requests.</p>
            <p>Skipped (no Sheet1 rows): {bulkProgress.skipped.length}. Errors: {bulkProgress.failed.length}.</p>
            {bulkProgress.skipped.length > 0 && <p>Skipped IDs: {bulkProgress.skipped.join(", ")}</p>}
            {bulkProgress.failed.length > 0 && <p>{bulkProgress.failed.join("; ")}</p>}
          </div>
        )}
        {isBetslipAnalyzed() && (
          <p className="text-sm text-gray-400 mt-2">
            This betslip has been analyzed before. Click to re-analyze with
            updated logic.
          </p>
        )}
      </div>

      {/* Filters */}
      {selectedBetslip && (storedResults || comparisonResults) && (
        <div className="mb-6 flex gap-4 items-center flex-wrap">
          <div>
            <label htmlFor="recommendation-result-filter" className="text-white text-sm font-medium mb-2 block">
              Show:
            </label>
            <select
              id="recommendation-result-filter"
              value={selectedFilter}
              onChange={(e) => setSelectedFilter(e.target.value)}
              className="px-3 py-2 rounded-lg bg-white/10 text-white border border-white/20"
            >
              <option value="all">All Results</option>
              <option value="correct">✅ Correct Only</option>
              <option value="wrong">❌ Wrong Only</option>
              <option value="pending">⏳ Pending Only</option>
              <option value="avoid">AVOID Only</option>
            </select>
          </div>
        </div>
      )}

      {/* Results Summary */}
      {((storedResults && storedResults.analysis) ||
        (comparisonResults && comparisonResults.analysis)) &&
        selectedBetslip && (
          <div className="mb-6 grid grid-cols-1 md:grid-cols-5 gap-4">
            <div className="tracker-card">
              <div className="text-2xl font-bold text-white">
                {
                  (storedResults?.analysis || comparisonResults?.analysis)
                    ?.total
                }
              </div>
              <div className="text-gray-300 text-sm">Total Recommendations</div>
            </div>
            <div className="tracker-card">
              <div className="text-2xl font-bold text-green-400">
                {
                  (storedResults?.analysis || comparisonResults?.analysis)
                    ?.correct
                }
              </div>
              <div className="text-gray-300 text-sm">✅ Correct</div>
            </div>
            <div className="tracker-card">
              <div className="text-2xl font-bold text-red-400">
                {
                  (storedResults?.analysis || comparisonResults?.analysis)
                    ?.wrong
                }
              </div>
              <div className="text-gray-300 text-sm">❌ Wrong</div>
            </div>
            <div className="tracker-card">
              <div className="text-2xl font-bold text-yellow-400">
                {
                  (storedResults?.analysis || comparisonResults?.analysis)
                    ?.pending
                }
              </div>
              <div className="text-gray-300 text-sm">⏳ Pending</div>
            </div>
            <div className="tracker-card">
              <div className="text-2xl font-bold text-blue-400">
                {(() => {
                  const summary = storedResults?.analysis || comparisonResults?.analysis;
                  const correct = Number(summary?.correct || 0);
                  const evaluated = correct + Number(summary?.wrong || 0);
                  return evaluated ? `${(100 * correct / evaluated).toFixed(1)}%` : "N/A";
                })()}
              </div>
              <div className="text-gray-300 text-sm">Stored betslip accuracy</div>
              <div className="text-gray-400 text-xs">Excludes AVOID, pending, and unscorable picks</div>
            </div>
          </div>
        )}

      {selectedBetslip && (() => {
        const avoid = (storedResults?.analysis || comparisonResults?.analysis)?.avoid;
        if (!avoid || !(avoid.loss + avoid.win + avoid.unscored)) return null;
        const graded = avoid.loss + avoid.win;
        return <section className="tracker-card mb-6" aria-label="AVOID recommendations">
          <h4 className="font-semibold text-white">AVOID recommendations</h4>
          <p className="mt-1 text-sm text-gray-300">
            {graded
              ? `${avoid.loss} of ${graded} bets lost after an AVOID recommendation (${(100 * avoid.loss / graded).toFixed(1)}%).`
              : "No wins or losses have been recorded for these AVOID recommendations."}
          </p>
          <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-2 text-sm text-gray-300">
            <div><dt>Your bet lost · AVOID helped</dt><dd className="font-semibold text-green-400">{avoid.loss}</dd></div>
            <div><dt>Your bet won · AVOID missed</dt><dd className="font-semibold text-red-400">{avoid.win}</dd></div>
            <div><dt>Pending or unscored</dt><dd className="font-semibold">{avoid.unscored}</dd></div>
          </dl>
        </section>;
      })()}

      {/* Confidence Factor Analysis */}
      {comparisonResults &&
        comparisonResults.analysis &&
        comparisonResults.analysis.confidenceFailures &&
        selectedBetslip && (
          <div className="mb-6 tracker-card">
            <h4 className="text-lg font-semibold text-white mb-4">
              Confidence Factor Failures
            </h4>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {Object.entries(
                comparisonResults.analysis.confidenceFailures
              ).map(([factor, count]) => (
                <div key={factor} className="text-center">
                  <div className="text-xl font-bold text-orange-400">
                    {count}
                  </div>
                  <div className="text-gray-300 text-sm capitalize">
                    {factor.replace(/([A-Z])/g, " $1").trim()}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

      {/* Detailed Results */}
      {filteredResults.length > 0 && selectedBetslip && (
        <div className="tracker-card">
          <h4 className="text-lg font-semibold text-white mb-4">
            Detailed Analysis ({filteredResults.length} results)
          </h4>
          <div className="tracker-table">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/20">
                  <th className="text-left py-3 px-2 text-white font-medium">
                    Game
                  </th>
                  <th className="text-left py-3 px-2 text-white font-medium">
                    Date
                  </th>
                  <th className="text-left py-3 px-2 text-white font-medium">
                    Recommendations (Primary/Secondary/Tertiary)
                  </th>
                  <th className="text-left py-3 px-2 text-white font-medium">
                    Your Bet
                  </th>
                  <th className="text-center py-3 px-2 text-white font-medium">
                    Score
                  </th>
                  <th className="text-left py-3 px-2 text-white font-medium">
                    Your Bet Result
                  </th>
                  <th className="text-center py-3 px-2 text-white font-medium">
                    System Result (P / S / T)
                  </th>
                  <th className="text-center py-3 px-2 text-white font-medium">
                    Confidence
                  </th>
                  <th className="text-left py-3 px-2 text-white font-medium">
                    Insight
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredResults.map((match, index) => (
                  <tr
                    key={index}
                    className={`border-b border-white/10 ${
                      avoidOutcome(match) === "loss" || (isScoredPick(match) && match.analysis.isCorrect)
                        ? "bg-green-500/5"
                        : avoidOutcome(match) === "win" || isScoredPick(match) ? "bg-red-500/5" : ""
                    }`}
                  >
                    <td className="py-3 px-2 text-white font-medium">
                      {match.home_team} vs {match.away_team}
                      {match.capture_kind === "late_original" && <span className="block text-xs text-gray-400">Late capture of original recommendation</span>}
                      {match.capture_kind === "retrospective" && <span className="block text-xs text-gray-400">Retrospective recommendation</span>}
                    </td>
                    <td className="py-3 px-2 text-gray-300">
                      {new Date(match.date).toLocaleDateString(undefined, {timeZone: "UTC"})}
                    </td>
                    <td className="py-3 px-2 text-white">
                      <div className="space-y-1">
                        <div className="text-green-400 font-medium">
                          🥇 Primary:{" "}
                          {match.primary_recommendation || match.recommendation}{" "}
                          {tierResultMark(match.system_primary_correct)}
                        </div>
                        <div className="text-yellow-400 text-sm">
                          🥈 Secondary:{" "}
                          {match.secondary_recommendation || "N/A"}
                          {match.secondary_recommendation
                            ? ` ${tierResultMark(match.system_secondary_correct)}`
                            : ""}
                        </div>
                        <div className="text-orange-400 text-sm">
                          🥉 Tertiary: {match.tertiary_recommendation || "N/A"}
                          {match.tertiary_recommendation
                            ? ` ${tierResultMark(match.system_tertiary_correct)}`
                            : ""}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-2 text-blue-300 font-medium">
                      {match.bet_selection || "N/A"}
                    </td>
                    <td className="py-3 px-2 text-center text-white font-semibold tabular-nums">
                      {match.actual_home_score != null &&
                      match.actual_away_score != null
                        ? `${match.actual_home_score}–${match.actual_away_score}`
                        : "—"}
                    </td>
                    <td className="py-3 px-2 text-white font-bold">
                      {match.actual_result === "Win"
                        ? "✅ WIN"
                        : match.actual_result === "Loss"
                        ? "❌ LOSS"
                        : match.actual_result || "⏳ PENDING"}
                      {avoidOutcome(match) && <span className="block text-xs font-normal text-gray-300">
                        {{loss: "AVOID helped", win: "AVOID missed", unscored: "AVOID unscored"}[avoidOutcome(match)]}
                      </span>}
                    </td>
                    <td className="py-3 px-2 text-center">
                      <div className="space-y-1 text-sm leading-tight">
                        <div>
                          <span className="text-green-400">P</span>{" "}
                          {tierResultMark(match.system_primary_correct)}
                        </div>
                        <div>
                          <span className="text-yellow-400">S</span>{" "}
                          {tierResultMark(match.system_secondary_correct)}
                        </div>
                        <div>
                          <span className="text-orange-400">T</span>{" "}
                          {tierResultMark(match.system_tertiary_correct)}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-2 text-center text-gray-300">
                      {match.confidence_score}%
                    </td>
                    <td className="py-3 px-2 text-gray-300 text-xs">
                      <div>
                        {match.insight || "N/A"}
                        {match.analysis &&
                          match.analysis.confidenceAnalysis &&
                          Object.keys(match.analysis.confidenceAnalysis)
                            .length > 0 && (
                            <div className="mt-2 space-y-1">
                              {Object.entries(
                                match.analysis.confidenceAnalysis
                              ).map(([factor, analysis]) => (
                                <div
                                  key={factor}
                                  className="text-orange-300 text-xs"
                                >
                                  <strong>{factor}:</strong> {analysis.issue}
                                </div>
                              ))}
                            </div>
                          )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* No Results Message */}
      {(storedResults || comparisonResults)?.matched?.length > 0 && filteredResults.length === 0 && selectedBetslip && (
        <div className="text-center py-8">
          <div className="text-4xl mb-4">📊</div>
          <h4 className="text-lg font-semibold text-white mb-2">
            No Results Found
          </h4>
          <p className="text-gray-300">
            {selectedFilter === "pending"
              ? "No pending recommendations found."
              : "No recommendations match the current filters."}
          </p>
        </div>
      )}

      {/* Initial State - only when no betslip selected or no games loaded */}
      {!selectedBetslip && (
        <div className="text-center py-8">
          <div className="text-4xl mb-4">🔍</div>
          <h4 className="text-lg font-semibold text-white mb-2">
            Select a betslip
          </h4>
          <p className="text-gray-300">
            Choose a betslip from the dropdown above to view its games and compare with Sheet1 results.
          </p>
        </div>
      )}
      {selectedBetslip && (!storedResults || !storedResults.matched || storedResults.matched.length === 0) && (
        <div className="text-center py-8">
          <div className="text-4xl mb-4">📋</div>
          <h4 className="text-lg font-semibold text-white mb-2">
            No games for this betslip
          </h4>
          <p className="text-gray-300">
            No saved games found for this betslip. Save this betslip from Bet Recommendations first.
          </p>
        </div>
      )}
    </div>
  );
};

export default RecommendationAnalysisTab;
