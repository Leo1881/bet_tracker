const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

// Use the fixture's calendar date. Booking IDs supply the year for DD-MMM.
export function normalizeFixtureDate(value, betId) {
  const input = String(value ?? "").trim();
  const short = input.match(/^(\d{1,2})-([a-z]{3})$/i);
  if (short) {
    const anchor = String(betId ?? "").trim().match(/^(\d{4}\/\d{2}\/\d{2})\s*-\s*\d+$/);
    const booked = anchor ? normalizeFixtureDate(anchor[1]) : null;
    const month = months.indexOf(short[2].toLowerCase()) + 1;
    if (!booked || !month) return null;

    let year = Number(booked.slice(0, 4));
    const bookedMonth = Number(booked.slice(5, 7));
    if (bookedMonth === 12 && month === 1) year++;
    if (bookedMonth === 1 && month === 12) year--;
    return normalizeFixtureDate(`${year}-${month}-${short[1]}`);
  }

  const full = input.match(/^(\d{4})([-/])(\d{1,2})\2(\d{1,2})(T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)?)?$/);
  if (!full) return null;

  const [, year, , month, day] = full;
  const iso = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  const calendarDate = new Date(iso + "T00:00:00Z");
  return Number.isFinite(calendarDate.getTime()) && calendarDate.toISOString().slice(0, 10) === iso ? iso : null;
}
