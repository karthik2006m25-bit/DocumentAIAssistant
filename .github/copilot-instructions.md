# VS Code GitHub Copilot Project Instructions: AI Research Assistant Platform

## 1. Project Overview & Role
You are GitHub Copilot acting as an expert Lead Full-Stack AI Engineer. Your goal is to guide and generate code for transforming the existing **Document AI Assistant** into a **Modular AI Research Platform**.

The platform assists researchers by:
1. Suggesting and refining research topics, questions, and outlines using LLM ideation.
2. Performing hybrid context retrieval combining local vector RAG (FAISS + Gemini embeddings) with live web search via the **Tavily Search API**.
3. Drafting academic paper sections with strict inline citation tracking (`[Author/URL, Year]`).
4. Exporting complete research papers into standard file formats (**Microsoft Word `.docx`**, **PDF**, **Markdown**).

---

## 2. Target Project Directory Structure
```text
research-assistant/
├── backend/
│   ├── app.py                      # FastAPI application & REST endpoints
│   ├── config.py                   # Environment settings & API keys
│   ├── requirements.txt
│   ├── .env.example
│   └── src/
│       ├── __init__.py
│       ├── pdf_loader.py           # Document ingestion & text extraction
│       ├── text_splitter.py        # Semantic chunking (1000 char / 200 overlap)
│       ├── embeddings.py           # Gemini embedding generator
│       ├── vector_store.py         # FAISS vector store & index manager
│       ├── tavily_search.py        # External web search via Tavily API
│       ├── retriever.py            # Hybrid search fusion engine (FAISS + Tavily RRF)
│       ├── llm.py                  # Prompt templates & section drafting engine
│       └── exporter.py             # Multi-format export engine (DOCX, PDF, MD)
└── frontend/
    ├── package.json
    ├── tailwind.config.js
    └── src/
        ├── App.jsx                 # Main layout with Tab Navigation
        ├── components/
        │   ├── Header.jsx          # App header & status indicators
        │   ├── Sidebar.jsx         # Source management & config controls
        │   ├── IdeationTab.jsx     # Topic brainstorming & outline editor
        │   ├── HybridSearchTab.jsx # RAG & Tavily live search view
        │   └── PaperWorkbench.jsx  # Paper editor, previewer & export controls
        └── services/
            └── api.js              # Axios/Fetch API client for FastAPI backend
```

---

## 3. Core Tech Stack & Guidelines

* **Backend**: Python 3.12, FastAPI, Pydantic v2, `tavily-python`, `faiss-cpu`, `google-generativeai`, `python-docx`, `fpdf2`, `uvicorn`.
* **Frontend**: React (Vite), Tailwind CSS, Lucide React icons, Axios.
* **Code Style Rules**:
  * Write clean, type-hinted Python functions with clear docstrings and comprehensive error handling (`try/except` with informative HTTP status codes).
  * Use modular FastAPI routers (`APIRouter`) or clean dependency injections.
  * Keep React components modular and functional, with state managed logically across tabs.

---

## 4. Module-Specific Implementation Rules for Copilot

### A. Tavily Search Integration (`backend/src/tavily_search.py`)
* Use the official `tavily-python` SDK (`from tavily import TavilyClient`).
* Implement a wrapper function `search_tavily(query: str, search_depth: str = "advanced", max_results: int = 5)`:
  ```python
  from tavily import TavilyClient
  import os

  class TavilySearchService:
      def __init__(self, api_key: str = None):
          self.api_key = api_key or os.getenv("TAVILY_API_KEY")
          if not self.api_key:
              raise ValueError("TAVILY_API_KEY is not configured.")
          self.client = TavilyClient(api_key=self.api_key)

      def search(self, query: str, max_results: int = 5) -> list[dict]:
          response = self.client.search(
              query=query,
              search_depth="advanced",
              max_results=max_results,
              include_answer=True,
              include_raw_content=False
          )
          return response.get("results", [])
  ```

### B. Hybrid Search & Fusion Engine (`backend/src/retriever.py`)
* Combine local FAISS vector search results with Tavily web search results.
* Implement **Reciprocal Rank Fusion (RRF)** or weighted scoring to merge local document chunks and web snippets into a unified context payload.
* Preserve source metadata (file name, page number, web URL, author, domain) for each chunk/snippet to enable accurate citation tracking.

### C. Backend API Routes (`backend/app.py`)
* Implement the following required REST endpoints:
  * `POST /api/documents/upload`: Handle file upload (PDF/DOCX), trigger text extraction, chunking, and FAISS vector indexing.
  * `POST /api/ideation`: Accept `{ topic: str, domain: str }` and return LLM-suggested sub-topics, research questions, and structured paper outlines as JSON.
  * `POST /api/search/hybrid`: Accept `{ query: str }` and return fused results from FAISS + Tavily API.
  * `POST /api/paper/generate`: Accept `{ title: str, outline: list, context: list }` to iteratively draft paper sections (Abstract, Introduction, Lit Review, Methodology, Findings, Conclusion, References).
  * `POST /api/paper/export`: Accept draft paper JSON and target format (`"docx"`, `"pdf"`, `"markdown"`) and return downloadable file binary.

### D. Multi-Format Exporter (`backend/src/exporter.py`)
* **Word (`.docx`)**:
  * Use `python-docx` to format title (24pt Bold), section headings (Heading 1/2), double-spaced body text, indented blockquotes, and hanging-indent references.
* **PDF (`.pdf`)**:
  * Use `fpdf2` or LaTeX templates to compile clean multi-page document PDFs with page numbers and standard margins.
* **Markdown (`.md`)**:
  * Clean Markdown syntax with standard `#`, `##`, `###` headings and citation block formatting.

### E. Frontend Multi-Tab Architecture (`frontend/src/App.jsx`)
* Create a 3-tab layout:
  1. `IdeationTab`: Inputs topic, renders interactive outline cards where users can add/delete/reorder sections.
  2. `HybridSearchTab`: Search bar querying both FAISS and Tavily API simultaneously, with visual badges distinguishing `[Local PDF]` hits from `[Web Search]` hits.
  3. `PaperWorkbench`: Markdown section editor on the left, live formatted document preview on the right, with "Export to DOCX / PDF / MD" action buttons.

---

## 5. Environment Variables (`.env`)
When writing backend code or configuration files, reference these variables:
```env
GEMINI_API_KEY=your_gemini_api_key_here
TAVILY_API_KEY=your_tavily_api_key_here
VECTOR_STORE_DIR=./faiss_index
UPLOAD_DIR=./data/uploads
PORT=8000
```

---

## 6. Prompt Engineering Standards for Paper Generation
When Copilot generates prompts in `backend/src/llm.py`:
* Always instruct the LLM to write in formal academic tone.
* Require inline citations using `[Author, Year]` for local paper chunks or `[Source Domain/Title, Year]` for Tavily web results.
* Return strict structured JSON where requested (e.g., for outline creation).

---
*Save this file as `.github/copilot-instructions.md` or `copilot-instructions.md` in the root of your project workspace to provide automatic context to GitHub Copilot in VS Code.*
