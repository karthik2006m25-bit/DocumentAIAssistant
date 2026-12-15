import axios from "axios";

export const api = axios.create({
  // Set VITE_API_URL (e.g. https://your-api.onrender.com) when the API is hosted separately.
  baseURL: import.meta.env.VITE_API_URL || "/",
  timeout: 120000,
});

export async function uploadDocument(file) {
  const formData = new FormData();
  formData.append("document", file);
  const { data } = await api.post("/api/documents/upload", formData);
  return data;
}

export async function getDocumentStatus(sessionId) {
  const { data } = await api.get(`/api/documents/${sessionId}/status`);
  return data;
}

export async function deleteDocument(sessionId) {
  const { data } = await api.delete(`/api/documents/${sessionId}`);
  return data;
}

export async function ideate(topic, domain) {
  const { data } = await api.post("/api/ideation", { topic, domain });
  return data;
}

export async function hybridSearch(query, sessionIds, maxResults = 5) {
  const normalizedIds = Array.isArray(sessionIds)
    ? sessionIds.filter(Boolean)
    : sessionIds
      ? [sessionIds]
      : [];
  const { data } = await api.post("/api/search/hybrid", {
    query,
    session_id: normalizedIds[0] || null,
    session_ids: normalizedIds,
    max_results: maxResults,
  });
  return data;
}

export async function askHybridFollowup(question, context, history) {
  const { data } = await api.post("/api/search/followup", {
    question,
    context,
    history,
  });
  return data;
}

export async function generatePaper(title, outline, context) {
  const { data } = await api.post("/api/paper/generate", {
    title,
    outline,
    context,
  });
  return data;
}

export async function exportPaper(title, paper, format) {
  const response = await api.post(
    "/api/paper/export",
    { title, paper, format },
    { responseType: "blob" },
  );
  const extension = format === "md" ? "md" : format === "latex" ? "tex" : format;
  const url = URL.createObjectURL(response.data);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `research-paper.${extension}`;
  anchor.click();
  URL.revokeObjectURL(url);
}
