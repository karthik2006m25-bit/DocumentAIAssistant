import { useEffect, useState } from "react";
import { deleteDocument, getDocumentStatus, uploadDocument } from "../services/api";

const ACCEPTED_EXTENSIONS = [".pdf", ".docx", ".pptx"];

function isSupportedFile(file) {
  const lower = (file?.name || "").toLowerCase();
  return ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export default function Sidebar({ sources, onSourcesChange, onError }) {
  const [pendingFiles, setPendingFiles] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const processingIds = sources
    .filter((source) => source.status === "processing" && source.sessionId)
    .map((source) => source.sessionId)
    .join(",");

  useEffect(() => {
    if (!processingIds) return undefined;

    const timer = window.setInterval(async () => {
      const activeIds = processingIds.split(",").filter(Boolean);
      const updates = await Promise.all(
        activeIds.map(async (sessionId) => {
          try {
            const result = await getDocumentStatus(sessionId);
            return { sessionId, result };
          } catch (error) {
            return {
              sessionId,
              result: {
                status: "failed",
                detail: error.response?.data?.detail || error.message,
              },
            };
          }
        }),
      );

      onSourcesChange((current) =>
        current.map((source) => {
          const match = updates.find((item) => item.sessionId === source.sessionId);
          if (!match || match.result.status === "processing") return source;
          if (match.result.status === "failed" && match.result.detail) {
            onError(match.result.detail);
          }
          return {
            ...source,
            status: match.result.status,
            error: match.result.detail || "",
          };
        }),
      );
    }, 700);

    return () => window.clearInterval(timer);
  }, [processingIds, onSourcesChange, onError]);

  function queueFiles(fileList) {
    const incoming = Array.from(fileList || []);
    const valid = incoming.filter(isSupportedFile);
    if (valid.length < incoming.length) {
      onError("Unsupported file skipped. Only PDF, DOCX, and PPTX files are supported.");
    }
    if (!valid.length) return;

    setPendingFiles((current) => {
      const existingKeys = new Set(current.map((file) => `${file.name}:${file.size}:${file.lastModified}`));
      const additions = valid.filter(
        (file) => !existingKeys.has(`${file.name}:${file.size}:${file.lastModified}`),
      );
      return [...current, ...additions];
    });
  }

  function removePendingFile(index) {
    setPendingFiles((current) => current.filter((_, itemIndex) => itemIndex !== index));
  }

  async function processDocuments(event) {
    event.preventDefault();
    if (!pendingFiles.length || isUploading) return;

    const batch = [...pendingFiles];
    setPendingFiles([]);
    setIsUploading(true);
    onError("");

    await Promise.all(
      batch.map(async (file) => {
        const tempId = `pending-${crypto.randomUUID()}`;
        onSourcesChange((current) => [
          ...current,
          { id: tempId, sessionId: "", filename: file.name, status: "processing", chunkCount: 0 },
        ]);

        try {
          const result = await uploadDocument(file);
          onSourcesChange((current) =>
            current.map((source) =>
              source.id === tempId
                ? {
                    ...source,
                    sessionId: result.session_id,
                    filename: result.filename || file.name,
                    chunkCount: result.chunk_count || 0,
                    status: result.status || "processing",
                  }
                : source,
            ),
          );
        } catch (error) {
          const detail = error.response?.data?.detail || error.message;
          onError(`${file.name}: ${detail}`);
          onSourcesChange((current) =>
            current.map((source) =>
              source.id === tempId ? { ...source, status: "failed", error: detail } : source,
            ),
          );
        }
      }),
    );

    setIsUploading(false);
  }

  async function removeSource(source) {
    onSourcesChange((current) => current.filter((item) => item.id !== source.id));
    if (source.sessionId && source.status !== "processing") {
      try {
        await deleteDocument(source.sessionId);
      } catch {
        // Ignore cleanup error if session was already cleared
      }
    }
  }

  const readyCount = sources.filter((source) => source.status === "ready").length;

  return (
    <aside className="research-sidebar">
      <div>
        <span className="eyebrow">SOURCE MANAGEMENT</span>
        <h2>Add research sources</h2>
      </div>
      <form onSubmit={processDocuments}>
        <label
          className={`source-drop ${isDragging ? "is-dragging" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setIsDragging(false);
            queueFiles(event.dataTransfer?.files);
          }}
        >
          <input
            type="file"
            accept=".pdf,.docx,.pptx"
            multiple
            onChange={(event) => {
              queueFiles(event.target.files);
              event.target.value = "";
            }}
          />
          <strong>
            {pendingFiles.length
              ? `${pendingFiles.length} file${pendingFiles.length > 1 ? "s" : ""} queued`
              : "Choose PDF, DOCX or PPTX files"}
          </strong>
          <span>Drop multiple files or click to browse</span>
        </label>

        {pendingFiles.length > 0 && (
          <ul className="pending-file-list" aria-label="Queued files to index">
            {pendingFiles.map((file, index) => (
              <li key={`${file.name}-${file.size}-${index}`}>
                <span className="pending-file-name" title={file.name}>{file.name}</span>
                <button
                  type="button"
                  className="remove-pending-file"
                  onClick={() => removePendingFile(index)}
                  aria-label={`Remove ${file.name} from queue`}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}

        <button
          className="primary-button"
          type="submit"
          disabled={!pendingFiles.length || isUploading}
        >
          {isUploading
            ? "Uploading..."
            : pendingFiles.length > 1
              ? `Add ${pendingFiles.length} sources`
              : "Add source"}
        </button>
      </form>

      {sources.length > 0 && (
        <div className="sources-section">
          <div className="sources-header">
            <span className="eyebrow">ACTIVE SOURCES</span>
            <span className="sources-badge">{readyCount}/{sources.length} ready</span>
          </div>
          <ul className="source-status-list" aria-label="Uploaded research sources">
            {sources.map((source) => (
              <li key={source.id} className="source-status">
                <span className={`status-dot ${source.status}`} />
                <div className="source-meta">
                  <strong title={source.filename}>{source.filename || "Document source"}</strong>
                  <span>
                    {source.status === "ready"
                      ? `Indexed${source.chunkCount ? ` · ${source.chunkCount} chunks` : ""}`
                      : source.status === "failed"
                        ? source.error || "Indexing failed"
                        : "Indexing..."}
                  </span>
                </div>
                <button
                  type="button"
                  className="remove-source-button"
                  onClick={() => removeSource(source)}
                  disabled={source.status === "processing"}
                  aria-label={`Remove ${source.filename}`}
                  title={source.status === "processing" ? "Wait for indexing to finish" : "Remove source"}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}
