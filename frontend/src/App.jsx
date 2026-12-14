import { useState } from "react";
import Header from "./components/Header";
import Sidebar from "./components/Sidebar";
import IdeationTab from "./components/IdeationTab";
import HybridSearchTab from "./components/HybridSearchTab";
import PaperWorkbench from "./components/PaperWorkbench";
import GeminiBackdrop from "./components/GeminiBackdrop";

const TABS = [
  { id: "ideation", label: "Ideation" },
  { id: "search", label: "Hybrid Search" },
  { id: "workbench", label: "Paper Workbench" },
];

export default function App() {
  const [activeTab, setActiveTab] = useState("ideation");
  const [sources, setSources] = useState([]);
  const [outline, setOutline] = useState([]);
  const [context, setContext] = useState([]);
  const [researchPoints, setResearchPoints] = useState([]);
  const [error, setError] = useState("");

  const readySessionIds = sources
    .filter((source) => source.status === "ready" && source.sessionId)
    .map((source) => source.sessionId);

  return (
    <main className="research-app dark-theme" data-mode={activeTab}>
      <GeminiBackdrop mode={activeTab} />
      <Header tabs={TABS} activeTab={activeTab} onTabChange={setActiveTab} />
      <section className="research-workspace">
        <Sidebar sources={sources} onSourcesChange={setSources} onError={setError} />
        <div className="research-content">
          {error && <div className="error-banner" role="alert">{error}</div>}
          {activeTab === "ideation" && <IdeationTab onOutline={setOutline} />}
          {activeTab === "search" && (
            <HybridSearchTab
              sessionIds={readySessionIds}
              onContextChange={setContext}
              researchPoints={researchPoints}
              onResearchPointsChange={setResearchPoints}
            />
          )}
          {activeTab === "workbench" && (
            <PaperWorkbench
              outline={outline}
              context={researchPoints.length ? researchPoints : context}
            />
          )}
        </div>
      </section>
    </main>
  );
}
