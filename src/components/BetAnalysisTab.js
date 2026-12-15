import React from "react";

const BetAnalysisTab = ({
  analyzeNewBets,
  isAnalyzing,
  generatePDFReport,
  saveBetslipToDb,
  isSavingBetslip,
  uploadStatus,
  analysisResults,
}) => {
  return (
    <section aria-label="Betslip analysis and upload" className="mb-6">
      <h4 className="mb-4 font-semibold text-white">Betslip actions</h4>
      {/* Fetch and Analyze Button */}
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
