import {normalizeFixtureDate} from "./fixtureDate.js";

const fixtureCalendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Johannesburg", year: "numeric", month: "2-digit", day: "2-digit",
});

function fixtureDay(date) {
  const parts = Object.fromEntries(fixtureCalendar.formatToParts(date).map(({type, value}) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function prepareBetslipUpload(recommendations, betId, {now = new Date(), generatedAt} = {}) {
  if (!Array.isArray(recommendations) || !recommendations.length) {
    throw new Error("No recommendations to save.");
  }
  const today = fixtureDay(now);
  const generated = typeof generatedAt === "string" ? new Date(generatedAt) : null;
  const validTimestamp = generated && Number.isFinite(generated.getTime()) &&
    generated.toISOString() === generatedAt && generated <= now;
  const generatedDay = validTimestamp ? fixtureDay(generated) : null;
  let lateOriginal = 0;
  let retrospective = 0;
  const rows = recommendations.map((row, index) => {
    const date = typeof row?.date === "string" ? normalizeFixtureDate(row.date, betId) : null;
    if (!date || date.startsWith("0000-")) throw new Error(`Upload blocked: missing or invalid fixture date at row ${index + 1}.`);
    let capture_kind = "live";
    if (date < today) {
      if (generatedDay && generatedDay < date) {
        capture_kind = "late_original";
        lateOriginal++;
      } else {
        capture_kind = "retrospective";
        retrospective++;
      }
    }
    return {...row, date, capture_kind};
  });
  return {rows, lateOriginal, retrospective, generatedAt: validTimestamp ? generatedAt : null};
}
