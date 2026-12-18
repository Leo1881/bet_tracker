const categories = {men: "Men", man: "Men", woman: "Women", women: "Women", reserve: "Reserve", reserves: "Reserve"};

export function teamCategory(value) {
  const key = String(value ?? "").trim().toLowerCase();
  if (/^u[ -]?\d{2}$/.test(key)) return "U" + key.slice(-2);
  return Object.prototype.hasOwnProperty.call(categories, key) ? categories[key] : "";
}

// Existing analytics, filters and team selectors use team names as their keys.
// Keep a separate label for every non-senior-men side, including incomplete rows.
export function categoryLabels(row) {
  if (!("TEAM_CATEGORY" in row)) return row;
  const category = teamCategory(row.TEAM_CATEGORY);
  const result = {...row, TEAM_CATEGORY: category};
  if (category === "Men") return result;
  const suffix = " [" + (category || "Unclassified") + "]";
  for (const field of ["HOME_TEAM", "AWAY_TEAM", "TEAM_INCLUDED"]) {
    const name = row[field];
    if (field === "TEAM_INCLUDED" && /^(over|under|draw|home or away)\b/i.test(name)) continue;
    if (typeof name === "string" && name.trim() && !name.endsWith(suffix)) {
      result[field] = name + suffix;
    }
  }
  return result;
}

// Restore the source names in uploaded predictions, diagnostics and Sheet3 inputs.
export function sourceNames(row) {
  const category = row.team_category ?? row.TEAM_CATEGORY;
  if (category === "Men" || category == null) return row;
  const suffix = " [" + (category || "Unclassified") + "]";
  const names = [row.home_team ?? row.HOME_TEAM, row.away_team ?? row.AWAY_TEAM,
    row.team_included ?? row.TEAM_INCLUDED].filter(name => typeof name === "string" && name.endsWith(suffix));
  const restore = value => {
    if (typeof value === "string") {
      return names.reduce((text, name) => text.split(name).join(name.slice(0, -suffix.length)), value);
    }
    if (Array.isArray(value)) return value.map(restore);
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([k,v]) => [k, restore(v)]));
    }
    return value;
  };
  return restore(row);
}
