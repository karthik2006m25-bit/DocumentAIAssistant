import { useState } from "react";
import { askHybridFollowup, hybridSearch } from "../services/api";

export default function HybridSearchTab({
  sessionIds = [],
  onContextChange,
  researchPoints,
  onResearchPointsChange,
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [counts, setCounts] = useState(null);
  const [loading, setLoading] = useState(false);
  const [followup, setFollowup] = useState("");
  const [messages, setMessages] = useState([]);
  const [sendingFollowup, setSendingFollowup] = useState(false);
  const [error, setError] = useState("");

  async function search(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const data = await hybridSearch(query, sessionIds);
      setResults(data.results || []);
      setCounts({ local: data.local_count, web: data.web_count });
      setMessages([]);
      onContextChange(data.results || []);
    } catch (requestError) {
      setError(requestError.response?.data?.detail || requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function submitFollowup(event) {
    event.preventDefault();
    const question = followup.trim();
    if (!question || !results.length || sendingFollowup) return;

    const history = messages.map(({ role, content }) => ({ role, content }));
    setMessages((current) => [...current, { role: "user", content: question }]);
    setFollowup("");
    setSendingFollowup(true);
    setError("");
    try {
      const data = await askHybridFollowup(question, results, history);
      setMessages((current) => [...current, { role: "assistant", content: data.answer }]);
    } catch (requestError) {
      setMessages((current) => current.slice(0, -1));
      setFollowup(question);
      setError(requestError.response?.data?.detail || requestError.message);
    } finally {
      setSendingFollowup(false);
    }
  }

  function pointIdentity(point) {
    return [
      point.source_type,
      point.url || point.filename || point.title || "",
      point.text || point.content || "",
    ].join("|");
  }

  function isSaved(point) {
    const identity = pointIdentity(point);
    return researchPoints.some((saved) => pointIdentity(saved) === identity);
  }

  function addPoint(point) {
    if (isSaved(point)) return;
    onResearchPointsChange((current) => [...current, point]);
  }

  function addFollowupPoint(content) {
    const citations = [...new Set(results.map((result) => result.citation).filter(Boolean))];
    addPoint({
      source_type: "synthesis",
      title: "Follow-up synthesis",
      content,
      citation: citations.join("; ") || "Hybrid search follow-up",
    });
  }

  function removePoint(index) {
    onResearchPointsChange((current) => current.filter((_, pointIndex) => pointIndex !== index));
  }

  function movePoint(index, direction) {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= researchPoints.length) return;
    onResearchPointsChange((current) => {
      const next = [...current];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
  }

  return (
    <section className="research-panel">
      <div className="panel-heading"><div><span className="eyebrow">HYBRID SEARCH</span><h1>Find local and live evidence</h1></div></div>
      <form className="search-form" onSubmit={search}>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search documents and the web..." required />
        <button className="primary-button" type="submit" disabled={loading}>{loading ? "Searching..." : "Search"}</button>
      </form>
      {error && <div className="error-banner" role="alert">{error}</div>}
      {counts && <div className="search-counts"><span>[Local Sources] {counts.local}</span><span>[Web Search] {counts.web}</span></div>}
      <div className="search-results">
        {results.map((result, index) => (
          <article key={`${result.url || result.filename}-${index}`} className="result-card">
            <span className={`source-badge ${result.source_type}`}>{result.source_type === "local" ? `[Local · ${result.filename || "Document"}]` : "[Web Search]"}</span>
            <h2>{result.title || result.filename || "Document passage"}</h2>
            {result.url && <a href={result.url} target="_blank" rel="noreferrer">{result.url}</a>}
            <p>{result.text || result.content || ""}</p>
            <code>{result.citation}</code>
            <button
              className="add-point-button"
              type="button"
              onClick={() => addPoint(result)}
              disabled={isSaved(result)}
            >
              {isSaved(result) ? "Added to research points" : "＋ Add research point"}
            </button>
          </article>
        ))}
      </div>
      <section className="research-points" aria-label="Collected research points">
        <div className="followup-heading">
          <div>
            <span className="eyebrow">YOUR RESEARCH</span>
            <h2>Research points <span className="point-count">{researchPoints.length}</span></h2>
          </div>
          {researchPoints.length > 0 && (
            <button
              className="clear-points-button"
              type="button"
              onClick={() => onResearchPointsChange([])}
            >
              Clear all
            </button>
          )}
        </div>
        {researchPoints.length === 0 ? (
          <p className="points-empty">Add useful search results or follow-up answers here. They’ll be available in Paper Workbench.</p>
        ) : (
          <ol className="points-list">
            {researchPoints.map((point, index) => (
              <li key={`${pointIdentity(point)}-${index}`}>
                <span className="point-number">{String(index + 1).padStart(2, "0")}</span>
                <div className="point-copy">
                  <strong>{point.title || point.filename || point.url || "Research finding"}</strong>
                  <p>{point.text || point.content || ""}</p>
                  {point.citation && <code>{point.citation}</code>}
                </div>
                <div className="point-controls">
                  <button type="button" onClick={() => movePoint(index, -1)} disabled={index === 0} aria-label={`Move research point ${index + 1} up`}>↑</button>
                  <button type="button" onClick={() => movePoint(index, 1)} disabled={index === researchPoints.length - 1} aria-label={`Move research point ${index + 1} down`}>↓</button>
                  <button type="button" onClick={() => removePoint(index)} aria-label={`Remove research point ${index + 1}`}>×</button>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
      {results.length > 0 && (
        <section className="followup-panel" aria-label="Ask follow-up questions">
          <div className="followup-heading">
            <div>
              <span className="eyebrow">KEEP EXPLORING</span>
              <h2>Ask a follow-up</h2>
            </div>
            <span className="followup-context-count">{results.length} sources in context</span>
          </div>
          {messages.length > 0 && (
            <div className="followup-messages" aria-live="polite">
              {messages.map((message, index) => (
                <article className={`followup-message ${message.role}`} key={`${index}-${message.role}`}>
                  <span>{message.role === "user" ? "You" : "Research assistant"}</span>
                  <p>{message.content}</p>
                  {message.role === "assistant" && (
                    <button className="add-point-button" type="button" onClick={() => addFollowupPoint(message.content)} disabled={isSaved({
                      source_type: "synthesis",
                      title: "Follow-up synthesis",
                      content: message.content,
                    })}>
                      {isSaved({
                        source_type: "synthesis",
                        title: "Follow-up synthesis",
                        content: message.content,
                      }) ? "Added to research points" : "＋ Add answer as a point"}
                    </button>
                  )}
                </article>
              ))}
              {sendingFollowup && (
                <div className="followup-thinking" role="status">
                  <span className="thinking-dots"><i /><i /><i /></span>
                  Reading the sources and putting the pieces together…
                </div>
              )}
            </div>
          )}
          <form className="followup-form" onSubmit={submitFollowup}>
            <label className="sr-only" htmlFor="hybrid-followup">Ask a follow-up about these results</label>
            <textarea
              id="hybrid-followup"
              value={followup}
              onChange={(event) => setFollowup(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  event.currentTarget.form.requestSubmit();
                }
              }}
              placeholder="Ask about the results, compare sources, or explore a detail…"
              rows={2}
              disabled={sendingFollowup}
              required
            />
            <button className="primary-button" type="submit" disabled={!followup.trim() || sendingFollowup}>
              {sendingFollowup ? "Thinking…" : "Ask"}
            </button>
            <span className="followup-hint">Enter to ask · Shift + Enter for a new line</span>
          </form>
        </section>
      )}
    </section>
  );
}
