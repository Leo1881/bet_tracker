// Sheet1 RESULT describes the bet, not which team won. Never infer it from goals.
export function confirmedResult(value) {
  return /^(win|won|loss|lost|lose)$/i.test(String(value ?? "").trim());
}

export function parseFinalScore(value) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && !/^\d+$/.test(value.trim())) return null;
  const score = Number(value);
  return Number.isSafeInteger(score) && score >= 0 && score <= 2147483647 ? score : null;
}

// Preserve pending rows for tracking while keeping live goals out of all consumers.
export function sheetHistoryRow(row) {
  if (row.RESULT == null && row.HOME_SCORE == null && row.AWAY_SCORE == null) return row;
  const result = String(row.RESULT ?? "").trim();
  if (confirmedResult(result) && parseFinalScore(row.HOME_SCORE) !== null &&
      parseFinalScore(row.AWAY_SCORE) !== null) return {...row, RESULT: result};
  const excluded = /^(void(ed)?|postponed|cancelled|canceled|push(ed)?|refund(ed)?)$/i.test(result);
  return {...row, HOME_SCORE: null, AWAY_SCORE: null, RESULT: excluded ? result : ""};
}
