import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { exportPaper, generatePaper } from "../services/api";

export default function PaperWorkbench({ outline, context }) {
  const [title, setTitle] = useState("");
  const [paper, setPaper] = useState({});
  const [activeSection, setActiveSection] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function generate() {
    setLoading(true);
    setError("");
    try {
      const data = await generatePaper(title, outline, context);
      setPaper(data.paper || {});
      setActiveSection(Object.keys(data.paper || {})[0] || "");
    } catch (requestError) {
      setError(requestError.response?.data?.detail || requestError.message);
    } finally {
      setLoading(false);
    }
  }

  function updateSection(value) {
    setPaper((current) => ({ ...current, [activeSection]: value }));
  }

  async function download(format) {
    try {
      await exportPaper(title || "Research Paper", paper, format);
    } catch (requestError) {
      setError(requestError.response?.data?.detail || requestError.message);
    }
  }

  const preview = Object.entries(paper)
    .map(([heading, body]) => `## ${heading}\n\n${body}`)
    .join("\n\n");

  return (
    <section className="research-panel workbench">
      <div className="panel-heading">
        <div><span className="eyebrow">PAPER WORKBENCH</span><h1>Draft and export</h1></div>
        <button className="primary-button" type="button" disabled={!title || loading} onClick={generate}>
          {loading ? "Drafting..." : "Generate draft"}
        </button>
      </div>
      <label className="title-field">Paper title<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Enter a descriptive title" /></label>
      {error && <div className="error-banner" role="alert">{error}</div>}
      <div className="workbench-grid">
        <div className="section-editor">
          <div className="section-tabs" role="tablist" aria-label="Paper sections">
            {Object.keys(paper).map((heading) => (
              <button key={heading} type="button" role="tab" aria-selected={activeSection === heading} className={activeSection === heading ? "active" : ""} onClick={() => setActiveSection(heading)}>{heading}</button>
            ))}
          </div>
          {activeSection ? (
            <textarea aria-label={`${activeSection} draft`} value={paper[activeSection] || ""} onChange={(e) => updateSection(e.target.value)} />
          ) : (
            <div className="editor-empty">Generate a draft to begin editing sections.</div>
          )}
        </div>
        <article className="paper-preview"><ReactMarkdown>{preview || "_Your formatted paper preview will appear here._"}</ReactMarkdown></article>
      </div>
      <div className="export-actions">
        <button type="button" onClick={() => download("docx")} disabled={!Object.keys(paper).length}>Export DOCX</button>
        <button type="button" onClick={() => download("pdf")} disabled={!Object.keys(paper).length}>Export PDF</button>
        <button type="button" onClick={() => download("md")} disabled={!Object.keys(paper).length}>Export MD</button>
        <button type="button" onClick={() => download("latex")} disabled={!Object.keys(paper).length}>Export LaTeX</button>
      </div>
    </section>
  );
}
