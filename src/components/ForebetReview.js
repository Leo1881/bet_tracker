import React, {useState} from "react";

export default function ForebetReview({rec,data,onApply,disabled}) {
  const [text,setText] = useState("");
  const [error,setError] = useState("");
  function apply(value) {
    try {
      onApply(rec,value);
      setError("");
      setText("");
    } catch (e) {
      setError(e.message);
    }
  }
  return <>
    {data && <section aria-label="Primary pick comparison" className="forebet-comparison" aria-live="polite">
      <div><span>Original Hybrid 10</span><strong>{data.original[0]}</strong></div>
      <div><span>Hybrid 10 + Forebet · {data.original[0] === data.enhanced[0] ? "Same pick" : "Pick changed"}</span>
        <strong>{data.enhanced[0]}</strong></div>
    </section>}
    <details className="forebet-review">
      <summary>Forebet {data ? "· "+data.quality+" · Review details" : "· Add match data"}</summary>
      <p>Paste the page with both team names. Only eligible markets can move. Model scores and safety checks stay the same.</p>
      <textarea aria-label={"Forebet data for "+rec.match} rows={5} maxLength={80000}
        placeholder="Paste Forebet match details here…" value={text}
        onChange={e=>{setText(e.target.value); setError("");}} />
      <button type="button" disabled={disabled || !text.trim()} onClick={()=>apply(text)}>Recalculate Recommendation</button>
      {data && <button type="button" disabled={disabled} onClick={()=>apply(null)}>Clear comparison</button>}
      {error && <p role="alert">{error}</p>}
      {data && <div role="status">
        <p><b>{data.quality} data</b> · {data.games.length} new results · {data.skipped} skipped (duplicates, existing or outside date range)</p>
        {data.probabilities && <p>Home / Draw / Away · {data.probabilities.map(p=>(100*p).toFixed(1)+"%").join(" / ")}</p>}
        <p>Hybrid 10 · {data.original.join(" → ")}<br/>With Forebet · {data.enhanced.join(" → ")}</p>
        <b>Ranking points after review</b>
        {data.adjustments.map(({pick,ranking,delta})=><div key={pick}>{pick} · {ranking.toFixed(2)} ({delta>0?"+":""}{delta.toFixed(2)})</div>)}
        <p>Experimental adjustment, up to 5 points. Forebet is display-only. Saving keeps the original Hybrid 10 picks.</p>
      </div>}
    </details>
  </>;
}
