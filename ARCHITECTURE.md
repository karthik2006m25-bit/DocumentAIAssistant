# Architecture — Karthik DOS Assistant

## 1. High-Level Overview

**Karthik DOS Assistant** is a full-stack RAG (Retrieval-Augmented Generation) and academic research platform. It pairs a **React + Vite** single-page application with a **FastAPI** backend that orchestrates multi-document indexing (**FAISS** + **Gemini Embeddings**), live web search (**Tavily**), **Reciprocal Rank Fusion (RRF)**, **Gemini LLM** synthesis, **Supabase** persistence, and multi-format paper export (**DOCX**, **PDF**, **Markdown**).

---

## 2. System Layers & Components

### A. Presentation Layer (`frontend/`)
- **Runtime & Bundler**: React 18, Vite 6 (`frontend/vite.config.js` proxies `/api/*` requests to `http://127.0.0.1:8000`).
- **Root State (`frontend/src/App.jsx`)**:
  - Manages active tab (`ideation` | `search` | `workbench`), uploaded `sources` array (multiple documents with per-file `sessionId`, `status`, `chunkCount`), `outline`, `context`, and curated `researchPoints`.
- **UI Modules (`frontend/src/components/`)**:
  - `GeminiBackdrop.jsx`: Interactive `<canvas>` starlight/4-point sparkle/silk-wave backdrop with mode-reactive palettes (`data-mode`).
  - `Header.jsx`: Personalized branding (*Karthik's Studio*) and time-of-day greeting.
  - `Sidebar.jsx`: Multi-file drag-and-drop queue, parallel uploads (`POST /api/documents/upload`), 700ms status polling (`GET /api/documents/{session_id}/status`), and per-source removal (`DELETE /api/documents/{session_id}`).
  - `IdeationTab.jsx`: Topic + domain form -> subtopics, research questions, and reorderable paper outline (`POST /api/ideation`).
  - `HybridSearchTab.jsx`: Multi-source local + web search (`POST /api/search/hybrid`), research-point curation, and citation-grounded follow-up Q&A (`POST /api/search/followup`).
  - `PaperWorkbench.jsx`: Section-by-section editor, live Markdown preview (`react-markdown`), draft generation (`POST /api/paper/generate`), and file export (`POST /api/paper/export`).
- **API Client (`frontend/src/services/api.js`)**: Axios instance (`timeout: 120000`) wrapping all backend endpoints and blob downloads.

### B. API & Orchestration Layer (`app.py`, `config.py`)
- **Framework**: FastAPI with CORS configured for `localhost:5173` / `127.0.0.1:5173`.
- **In-Memory Session Store**: `document_sessions: dict[str, DocumentSession]` holds each uploaded file's `filename`, `FAISS` index, text `chunks`, processing state (`is_processing`, `processing_error`), and `messages`.
- **Async Execution Model**: CPU-bound and blocking I/O calls (text extraction, chunking, embedding, FAISS search, LLM calls, Tavily search, Supabase writes) are offloaded via `starlette.concurrency.run_in_threadpool`; document indexing runs in FastAPI `BackgroundTasks`.

### C. Core Processing & AI Pipeline (`src/`)
| Module | Responsibility | Key Implementation |
| --- | --- | --- |
| `src/pdf_loader.py` | Document text extraction | `pymupdf` (PDF with `[Page N]`), `python-docx` (paragraphs + `[Table N]`), `python-pptx` (slides with `[Slide N]`) |
| `src/text_splitter.py` | Chunking | `RecursiveCharacterTextSplitter` (`chunk_size=1000`, `chunk_overlap=200`) |
| `src/embeddings.py` | Vector embeddings | `GoogleGenerativeAIEmbeddings` (`gemini-embedding-001`, lazy singleton) |
| `src/vector_store.py` | Vector index | `faiss.IndexFlatL2` over `float32` NumPy arrays |
| `src/retriever.py` | Retrieval & rank fusion | `retrieve_chunks` (top-$k$ FAISS L2 search) + `reciprocal_rank_fusion` ($k=60$) across multiple local sessions and web results |
| `src/tavily_search.py` | Live web search | `TavilySearchService` (`search_depth="advanced"`) |
| `src/llm.py` | LLM generation | `ChatGoogleGenerativeAI` (`gemini-3.1-flash-lite`, REST transport) for Q&A, ideation JSON, follow-ups, and paper section JSON |
| `src/exporter.py` | Document export | `build_markdown` (`.md`), `export_docx` (`python-docx`), `export_pdf` (`fpdf2`) |
| `src/database.py` | Persistence | Optional **Supabase** client logging to `conversations`, `queries`, and `responses` tables |

---

## 3. Core Data Flows

### 1. Multi-Document Ingestion Flow
```text
User drops PDF/DOCX/PPTX files (Sidebar.jsx)
  └─▶ POST /api/documents/upload (parallel per file)
        ├─▶ Save raw bytes to data/uploads/<uuid>.<ext>
        ├─▶ extract_text() -> split_text(1000/200)
        ├─▶ Create DocumentSession in document_sessions[session_id]
        └─▶ BackgroundTasks: index_document()
              └─▶ create_embeddings() -> create_vector_store(FAISS IndexFlatL2)
  └─▶ Frontend polls GET /api/documents/{session_id}/status every 700ms until "ready"
```

### 2. Hybrid Search & Follow-Up Flow
```text
Query + ready session_ids[] (HybridSearchTab.jsx)
  └─▶ POST /api/search/hybrid
        ├─▶ For each ready session_id: retrieve_chunks(query, k=max_results)
        ├─▶ TavilySearchService.search(query, max_results)
        └─▶ reciprocal_rank_fusion([*local_lists, normalized_web], k=60)
              └─▶ Ranked results returned with [Filename, n.d.] / [Title, n.d.] citations
  └─▶ User curates Research Points or asks follow-up -> POST /api/search/followup (answer_research_followup)
```

### 3. Paper Drafting & Export Flow
```text
Title + Outline (IdeationTab) + Research Points / Search Context (HybridSearchTab)
  └─▶ POST /api/paper/generate -> generate_paper_sections() -> JSON {section: body}
  └─▶ User edits sections in PaperWorkbench.jsx with live ReactMarkdown preview
  └─▶ POST /api/paper/export (format: docx | pdf | md) -> Binary download
```

---

## 4. API Endpoints Reference

| Method & Path | Purpose |
| --- | --- |
| `GET /api/health` | Reports API status and whether Gemini & Supabase env vars are configured |
| `POST /api/documents` / `/api/documents/upload` | Uploads, extracts, chunks, and queues background FAISS indexing |
| `GET /api/documents/{session_id}/status` | Returns `processing`, `ready`, or `failed` |
| `DELETE /api/documents/{session_id}` | Removes an indexed document session from memory |
| `POST /api/chat` | Single-document RAG Q&A with Supabase logging |
| `DELETE /api/documents/{session_id}/conversation` | Clears in-memory messages and rotates `session_id` |
| `POST /api/ideation` | Generates subtopics, research questions, and paper outline |
| `POST /api/search/hybrid` | Fuses multi-document FAISS results with Tavily web results via RRF |
| `POST /api/search/followup` | Answers follow-up questions grounded in current search sources |
| `POST /api/paper/generate` | Drafts structured academic paper sections with citations |
| `POST /api/paper/export` | Exports drafted paper as `.docx`, `.pdf`, or `.md` |

---

## 5. Architectural Constraints & Scaling Notes
- **Ephemeral Vector State**: `document_sessions` and FAISS indexes live strictly in the FastAPI process memory; restarting Uvicorn clears active indexes (though raw uploads remain in `data/uploads/`).
- **Single-Process Concurrency**: Global `llm` and `embeddings` clients and `document_sessions` dict assume a single Uvicorn worker (`--workers 1`). Scaling to multiple workers would require an external vector DB (e.g., pgvector/Qdrant) and shared session store (e.g., Redis).
- **Supabase Optionality**: If `SUPABASE_URL` / `SUPABASE_KEY` are omitted, `src/database.py` gracefully no-ops without blocking `/api/chat`.
