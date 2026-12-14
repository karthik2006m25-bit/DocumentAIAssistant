import { useState } from "react";
import { ideate } from "../services/api";

export default function IdeationTab({ onOutline }) {
  const [topic, setTopic] = useState("");
  const [domain, setDomain] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const data = await ideate(topic, domain);
      setResult(data);
      onOutline(data.outline || []);
    } catch (requestError) {
      setError(requestError.response?.data?.detail || requestError.message);
    } finally {
      setLoading(false);
    }
  }

  function moveItem(index, direction) {
    if (!result?.outline) return;
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= result.outline.length) return;
    const outline = [...result.outline];
    [outline[index], outline[nextIndex]] = [outline[nextIndex], outline[index]];
    const next = { ...result, outline };
    setResult(next);
    onOutline(outline);
  }

  return (
    <section className="research-panel">
      <div className="panel-heading">
        <div><span className="eyebrow">IDEATION</span><h1>Shape a research direction</h1></div>
      </div>
      <form className="ideation-form" onSubmit={submit}>
        <label>Research topic<input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Human-AI collaboration" required /></label>
        <label>Domain<input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="e.g. HCI, education" /></label>
        <button className="primary-button" type="submit" disabled={loading}>{loading ? "Generating..." : "Generate research plan"}</button>
      </form>
      {error && <div className="error-banner" role="alert">{error}</div>}
      {result && (
        <div className="ideation-grid">
          <article><h2>Subtopics</h2><ul>{result.subtopics?.map((item, i) => <li key={i}>{item}</li>)}</ul></article>
          <article><h2>Research questions</h2><ul>{result.research_questions?.map((item, i) => <li key={i}>{item}</li>)}</ul></article>
          <article className="outline-card"><h2>Paper outline</h2>
            {result.outline?.map((item, i) => (
              <div className="outline-item" key={`${item.title}-${i}`}>
                <div><strong>{item.title}</strong><p>{item.description}</p></div>
                <span><button type="button" onClick={() => moveItem(i, -1)} aria-label={`Move ${item.title} up`}>↑</button><button type="button" onClick={() => moveItem(i, 1)} aria-label={`Move ${item.title} down`}>↓</button></span>
              </div>
            ))}
          </article>
        </div>
      )}
    </section>
  );
}
