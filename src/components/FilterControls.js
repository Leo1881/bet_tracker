import { useId } from "react";
import { outcomeLabels } from "../services/dashboardService";

const selectFields = [
  ["team", "Team", "All teams"],
  ["country", "Country", "All countries"],
  ["league", "League", "All leagues"],
  ["betType", "Market", "All markets"],
  ["betSelection", "Selection", "All selections"],
  ["result", "Outcome", "All outcomes"],
];

const controlClass = "w-full min-w-0 rounded-lg border border-white/25 bg-[#202631] px-3 py-2 text-white disabled:opacity-50";

export default function FilterControls({
  expanded, onToggle, filters, onChange, options, count, rangeError,
  onReset, minimumSample, onMinimumSampleChange, defaultMinimumSample,
}) {
  const id = useId();
  const sampleValid = Number.isSafeInteger(Number(minimumSample)) && Number(minimumSample) >= 1;
  return (
    <section aria-label="Dashboard filters" className="mb-5 rounded-xl border border-white/20 bg-white/5 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" aria-expanded={expanded} aria-controls={id} onClick={onToggle}
          className="rounded-lg bg-[#2662a7] px-3 py-2 font-semibold text-white hover:bg-[#3275bf]">
          {expanded ? "Hide filters" : "Show filters"}
        </button>
        <span className="text-sm text-gray-300">{count} active {count === 1 ? "filter" : "filters"}</span>
        {count > 0 && <button type="button" onClick={onReset}
          className="px-2 py-2 text-sm font-semibold text-blue-200 underline underline-offset-4">
          Reset filters
        </button>}
      </div>
      <div id={id} hidden={!expanded}>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {selectFields.map(([field, label, all]) => (
            <label key={field} className="min-w-0 text-sm text-gray-200">
              <span className="mb-1 block">{label}</span>
              <select className={controlClass} value={filters[field] ?? ""}
                disabled={field === "league" && !filters.country}
                onChange={event => onChange(field, event.target.value)}>
                <option value="">{field === "league" && !filters.country ? "Select a country" : all}</option>
                {(field === "result" ? Object.entries(outcomeLabels) : options[field]).map(([value, name]) => (
                  <option key={value} value={value}>{name}</option>
                ))}
              </select>
            </label>
          ))}
          {[["minWinRate", "Minimum team win rate (%)", "0"], ["maxWinRate", "Maximum team win rate (%)", "100"]]
            .map(([field, label, placeholder]) => (
              <label key={field} className="text-sm text-gray-200">
                <span className="mb-1 block">{label}</span>
                <input className={controlClass} type="number" min="0" max="100" step="any"
                  placeholder={placeholder} value={filters[field] ?? ""}
                  aria-invalid={Boolean(rangeError)} aria-describedby={`${id}-range`}
                  onChange={event => onChange(field, event.target.value)} />
              </label>
            ))}
          <label className="text-sm text-gray-200">
            <span className="mb-1 block">Minimum settled sample for rankings</span>
            <input className={controlClass} type="number" min="1" step="1"
              value={minimumSample} aria-invalid={!sampleValid && minimumSample !== ""}
              aria-describedby={sampleValid ? undefined : `${id}-sample`}
              onChange={event => onMinimumSampleChange(event.target.value)} />
            {!sampleValid && <span id={`${id}-sample`} className="mt-1 block text-amber-200">
              Using the default of {defaultMinimumSample}. Enter a positive whole number.
            </span>}
          </label>
        </div>
        <p id={`${id}-range`} className="mt-3 text-sm text-gray-300">
          Team rates use all historical settled selections involving each team in its competition.
          With no team selected, either participant can qualify. A team needs at least one settled selection.
        </p>
      </div>
      {rangeError && <p role="alert" className="mt-3 text-sm text-amber-200">{rangeError}</p>}
    </section>
  );
}
