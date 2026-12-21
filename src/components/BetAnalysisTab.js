import React from "react";

const BetAnalysisTab = ({
  analyzeNewBets,
  isAnalyzing,
  generatePDFReport,
  saveBetslipToDb,
  isSavingBetslip,
  hybridReady,
  uploadStatus,
  analysisResults,
}) => {
  return (
    <section aria-label="Betslip analysis and upload" className="mb-6">
      <h4 className="mb-4 font-semibold text-white">Betslip actions</h4>
      <p className="mb-3 text-sm text-gray-200" role="status">
        {analysisResults?.length && !isAnalyzing
          ? (hybridReady ? "Generated with Hybrid 10 · Under markets excluded" : "Run Fetch & Analyze New Bets for fresh Hybrid 10 picks.")
          : "Active engine · Hybrid 10 · Under markets excluded"}
      </p>
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <button
          onClick={analyzeNewBets}
          disabled={isAnalyzing || isSavingBetslip}
          className="tracker-primary"
        >
          {isAnalyzing ? "🔄 Analyzing..." : "Fetch & Analyze New Bets"}
        </button>
        <button
          onClick={generatePDFReport}
          disabled={!analysisResults || analysisResults.length === 0}
          className="tracker-button"
        >
          📄 Generate PDF Report
        </button>
        <button
          onClick={saveBetslipToDb}
          disabled={
            !analysisResults ||
            analysisResults.length === 0 ||
            isSavingBetslip ||
            isAnalyzing
          }
          className="tracker-button"
        >
          {isSavingBetslip ? "💾 Uploading..." : "Save Recommendations"}
        </button>
        <span role="status" className="text-sm text-gray-300">{uploadStatus}</span>
      </div>
    </section>
  );
};

export default BetAnalysisTab;
