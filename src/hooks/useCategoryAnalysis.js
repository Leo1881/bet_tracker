import {useEffect, useRef, useState} from "react";
import {fetchSheetData} from "../utils/fetchSheetData";
import {teamCategory} from "../utils/teamCategory";

const usable = rows => rows?.some(row => teamCategory(row.TEAM_CATEGORY));

// The analysis hooks close over the history of the current render. Resume
// only after React has committed the replacement history to those hooks.
export function useCategoryAnalysis(bets, setBets, setFilteredBets, setBusy, analyze) {
  const [pending, setPending] = useState(null);
  const loading = useRef(false);
  useEffect(() => {
    if (!pending || !loading.current) return;
    setPending(null);
    loading.current = false;
    if (bets === pending) analyze();
    else {
      setBusy(false);
      alert("History changed while reloading Sheet1. Please run analysis again.");
    }
  }, [pending, bets, analyze, setBusy]);

  return async () => {
    if (loading.current) return;
    if (usable(bets)) return analyze();
    loading.current = true;
    setBusy(true);
    let scheduled = false;
    try {
      const rows = await fetchSheetData("Sheet1", {fallbackToDatabase: false});
      if (!usable(rows)) {
        alert("Sheet1 reloaded but has no recognised TEAM_CATEGORY values. Analysis stopped.");
        return;
      }
      setBets(rows);
      setFilteredBets(rows);
      setPending(rows);
      scheduled = true;
    } catch (error) {
      alert("Could not reload Sheet1 for analysis. Please retry. " + error.message);
    } finally {
      // Release on failure. On success the next render starts analysis.
      if (!scheduled) {
        loading.current = false;
        setBusy(false);
      }
    }
  };
}
