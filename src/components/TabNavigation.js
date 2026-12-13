import React, { useId, useState } from "react";

const tabs = [
  { id: "recommendations", label: "Bet Recommendations", icon: "🎯" },
  { id: "quickLookup", label: "Quick Lookup", icon: "🔎" },
  { id: "query", label: "Query", icon: "🔍" },
  { id: "betSlips", label: "Bet Slips", icon: "📝" },
  { id: "lossPatterns", label: "Loss Patterns", icon: "📉" },
  { id: "winPatterns", label: "Win Patterns", icon: "📈" },
  { id: "avoidTeams", label: "Avoid Teams", icon: "🚫" },
  { id: "performance", label: "Performance", icon: "⚡" },
  { id: "topTeams", label: "Top Teams", icon: "🏆" },
  { id: "teamForm", label: "Team Form", icon: "🔥" },
  { id: "teamComparison", label: "Team Comparison", icon: "⚖️" },
  { id: "swOuCombo", label: "Combo", icon: "🔗" },
  { id: "scoringAnalysis", label: "Scoring Analysis", icon: "⚽" },
  { id: "predictionAccuracy", label: "Prediction Accuracy", icon: "🎯" },
  { id: "recommendationAnalysis", label: "Recommendation Analysis", icon: "📋" },
  { id: "data", label: "Data View", icon: "📊" },
];

const activeTabIds = new Set([...tabs.map(tab => tab.id), "dailyGames", "teamNotes"]);

export function resolveActiveTab(tab) {
  if (tab === "betAnalysis") return "recommendations";
  return activeTabIds.has(tab) ? tab : "data";
}

const TabNavigation = ({ activeTab, setActiveTab }) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const mobileMenuId = useId();
  const activeTabData = tabs.find(tab => tab.id === activeTab);

  return (
    <nav aria-label="Bet Tracker views" className="tracker-card mb-6 w-full p-2">
      {/* Mobile Navigation */}
      <div className="block md:hidden">
        {/* Mobile Tab Selector */}
        <button
          type="button"
          aria-expanded={isMobileMenuOpen}
          aria-controls={mobileMenuId}
          onClick={() => setIsMobileMenuOpen(open => !open)}
          className="tracker-button flex w-full items-center justify-between text-left"
        >
          <div className="flex items-center">
            <span className="text-xl mr-3">{activeTabData?.icon}</span>
            <span className="font-semibold">{activeTabData?.label ?? "Choose a view"}</span>
          </div>
          <span className="text-gray-400" aria-hidden="true">
            {isMobileMenuOpen ? "▲" : "▼"}
          </span>
        </button>

        {/* Mobile Tab Menu */}
        <div id={mobileMenuId} hidden={!isMobileMenuOpen} className="mt-2">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                setIsMobileMenuOpen(false);
              }}
              type="button"
              aria-current={activeTab === tab.id ? "page" : undefined}
              className="tracker-nav-item flex w-full items-center"
            >
              <span className="text-lg mr-3">{tab.icon}</span>
              <span className="font-medium">{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Desktop Navigation */}
      <div className="hidden w-full auto-rows-fr grid-cols-4 gap-2 md:grid lg:grid-cols-8">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            type="button"
            aria-current={activeTab === tab.id ? "page" : undefined}
            className="tracker-nav-item flex min-h-12 min-w-0 items-center justify-center !px-1.5 !text-center !text-xs !leading-tight [overflow-wrap:anywhere] xl:!text-sm"
          >
            {tab.label}
          </button>
        ))}
      </div>
    </nav>
  );
};

export default TabNavigation;
