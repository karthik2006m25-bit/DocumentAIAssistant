import uuid
import os
import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional
from typing import Literal

from fastapi import BackgroundTasks, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from google.api_core.exceptions import (
    DeadlineExceeded,
    ResourceExhausted,
    ServiceUnavailable,
)
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from src.database import save_message, save_query, save_response
from src.embeddings import create_embeddings, get_embeddings
from src.llm import (
    generate_answer,
    generate_paper_sections,
    generate_research_ideation,
    answer_research_followup,
)
from src.pdf_loader import extract_text
from src.retriever import retrieve_chunks
from src.text_splitter import split_text
from src.vector_store import create_vector_store
from src.tavily_search import TavilySearchService
from src.retriever import reciprocal_rank_fusion
from src.exporter import build_latex, build_markdown, export_docx, export_pdf


SUPPORTED_FILE_TYPES = {".pdf", ".docx", ".pptx"}
logger = logging.getLogger(__name__)


@dataclass
class DocumentSession:
    filename: str
    index: Optional[object]
    chunks: list[str]
    is_processing: bool = True
    processing_error: Optional[str] = None
    messages: list[dict[str, str]] = field(default_factory=list)


class ChatRequest(BaseModel):
    session_id: str
    question: str = Field(min_length=1, max_length=4000)


class ChatResponse(BaseModel):
    answer: str
    retrieved_chunks: list[str]


class IdeationRequest(BaseModel):
    topic: str = Field(min_length=1, max_length=1000)
    domain: str = Field(default="", max_length=500)


class HybridSearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=2000)
    session_id: Optional[str] = None
    session_ids: list[str] = Field(default_factory=list, max_length=20)
    max_results: int = Field(default=5, ge=1, le=10)


class FollowupSource(BaseModel):
    title: Optional[str] = Field(default=None, max_length=500)
    filename: Optional[str] = Field(default=None, max_length=500)
    url: Optional[str] = Field(default=None, max_length=2000)
    domain: Optional[str] = Field(default=None, max_length=500)
    text: Optional[str] = Field(default=None, max_length=12000)
    content: Optional[str] = Field(default=None, max_length=12000)
    citation: Optional[str] = Field(default=None, max_length=1000)


class FollowupMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class HybridFollowupRequest(BaseModel):
    question: str = Field(min_length=1, max_length=4000)
    context: list[FollowupSource] = Field(min_length=1, max_length=10)
    history: list[FollowupMessage] = Field(default_factory=list, max_length=20)


class PaperGenerateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=500)
    outline: list = Field(default_factory=list)
    context: list = Field(default_factory=list)


class PaperExportRequest(BaseModel):
    title: str = Field(min_length=1, max_length=500)
    paper: dict[str, str] = Field(default_factory=dict)
    format: str = Field(pattern="^(docx|pdf|markdown|md|latex|tex)$")


app = FastAPI(title="Karthik DOS Assistant API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip().rstrip("/")
        for origin in os.getenv(
            "ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
        ).split(",")
        if origin.strip()
    ],
    # Optional, e.g. ^https://.*\.vercel\.app$ to allow Vercel preview deploys.
    allow_origin_regex=os.getenv("ALLOWED_ORIGIN_REGEX") or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

document_sessions: dict[str, DocumentSession] = {}


@app.get("/api/health")
async def health_check():
    return {
        "status": "ok",
        "gemini_configured": bool(
            os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
        ),
        "supabase_configured": bool(
            os.getenv("SUPABASE_URL") and os.getenv("SUPABASE_KEY")
        ),
    }


def index_document(session: DocumentSession):
    try:
        vectors = create_embeddings(session.chunks)
        session.index = create_vector_store(vectors)
    except ResourceExhausted:
        session.processing_error = (
            "Gemini API quota exhausted while indexing the document. "
            "Wait for the quota to reset or enable billing/increase the quota."
        )
        logger.exception("Gemini quota exhausted while indexing document")
    except Exception as exc:
        session.processing_error = f"Document indexing failed: {exc}"
        logger.exception("Document indexing failed")
    finally:
        session.is_processing = False


@app.post("/api/documents")
async def process_document(
    background_tasks: BackgroundTasks,
    document: UploadFile = File(...),
):
    filename = Path(document.filename or "").name
    suffix = Path(filename).suffix.lower()
    if suffix not in SUPPORTED_FILE_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file type. Upload a PDF, DOCX, or PPTX document.",
        )

    content = await document.read()
    if not content:
        raise HTTPException(status_code=400, detail="The uploaded document is empty.")

    upload_dir = Path("data/uploads")
    upload_dir.mkdir(parents=True, exist_ok=True)
    document_path = upload_dir / f"{uuid.uuid4()}{suffix}"
    document_path.write_bytes(content)

    try:
        text = await run_in_threadpool(extract_text, str(document_path))
    except Exception as exc:
        document_path.unlink(missing_ok=True)
        logger.exception("Could not extract text from uploaded document")
        raise HTTPException(
            status_code=422,
            detail=f"The uploaded document could not be read: {exc}",
        ) from exc
    if not text.strip():
        raise HTTPException(
            status_code=422,
            detail="Could not extract text from this document. It may be scanned or image-based.",
        )

    chunks = await run_in_threadpool(split_text, text)
    if not chunks:
        raise HTTPException(status_code=422, detail="No text chunks were created.")

    session_id = str(uuid.uuid4())
    session = DocumentSession(
        filename=filename,
        index=None,
        chunks=chunks,
    )
    document_sessions[session_id] = session
    background_tasks.add_task(index_document, session)
    return {
        "session_id": session_id,
        "filename": filename,
        "chunk_count": len(chunks),
        "text_preview": " ".join(text.split())[:240],
        "status": "processing",
    }


@app.get("/api/documents/{session_id}/status")
async def document_status(session_id: str):
    session = document_sessions.get(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Document session not found.")

    if session.is_processing:
        return {"status": "processing"}
    if session.processing_error:
        return {"status": "failed", "detail": session.processing_error}
    return {"status": "ready"}


@app.post("/api/chat", response_model=ChatResponse)
async def chat(request: ChatRequest):
    session = document_sessions.get(request.session_id)
    if session is None:
        raise HTTPException(
            status_code=404,
            detail="Document session not found. Please upload and process your document again.",
        )
    if session.is_processing:
        raise HTTPException(status_code=409, detail="Document indexing is still in progress.")
    if session.processing_error or session.index is None:
        raise HTTPException(
            status_code=503,
            detail=session.processing_error or "Document indexing did not complete.",
        )

    question = request.question.strip()
    if not question:
        raise HTTPException(status_code=422, detail="Question cannot be blank.")

    session.messages.append({"role": "user", "content": question})
    await run_in_threadpool(save_message, request.session_id, "user", question)
    await run_in_threadpool(save_query, request.session_id, "user", question)

    try:
        relevant_chunks = await run_in_threadpool(
            retrieve_chunks,
            question,
            get_embeddings(),
            session.index,
            session.chunks,
            3,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Document retrieval failed: {exc}",
        ) from exc

    if not relevant_chunks:
        answer = "I couldn't find relevant information in the uploaded document."
    else:
        conversation_history = "".join(
            f"{message['role'].upper()}: {message['content']}\n"
            for message in session.messages[:-1]
        )
        context = "\n\n".join(relevant_chunks)
        prompt = f"""
You are an AI Document Assistant.
You are created by Karthik Manoj.

Answer the user's question using ONLY the
information available in the document context.

You also have access to the previous conversation
to understand follow-up questions.

Do NOT use outside knowledge.

If the answer cannot be found in the document context,
say:

"I couldn't find the answer in the uploaded document."

Previous conversation:
{conversation_history}

Document context:
{context}

Current question:
{question}

Answer clearly and concisely.
"""
        try:
            answer = await run_in_threadpool(
                generate_answer,
                question,
                relevant_chunks,
            )
        except ResourceExhausted as exc:
            raise HTTPException(
                status_code=429,
                detail=(
                    "Gemini API quota exhausted. Wait for the quota to reset, "
                    "or enable billing/increase the quota for this API project."
                ),
            ) from exc
        except (DeadlineExceeded, ServiceUnavailable) as exc:
            raise HTTPException(
                status_code=503,
                detail=(
                    "Gemini is temporarily unavailable or experiencing high demand. "
                    "Wait briefly and try your question again."
                ),
            ) from exc
        except Exception as exc:
            raise HTTPException(
                status_code=503,
                detail=f"Answer generation failed: {exc}",
            ) from exc

    session.messages.append({"role": "assistant", "content": answer})
    await run_in_threadpool(
        save_message, request.session_id, "assistant", answer
    )
    await run_in_threadpool(
        save_response, request.session_id, "assistant", answer
    )

    return ChatResponse(answer=answer, retrieved_chunks=relevant_chunks)


@app.delete("/api/documents/{session_id}/conversation")
async def clear_conversation(session_id: str):
    session = document_sessions.get(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Document session not found.")
    if session.is_processing:
        raise HTTPException(status_code=409, detail="Document indexing is still in progress.")

    document_sessions.pop(session_id)
    new_session_id = str(uuid.uuid4())
    session.messages.clear()
    document_sessions[new_session_id] = session
    return {"session_id": new_session_id}


@app.post("/api/documents/upload")
async def upload_document_alias(
    background_tasks: BackgroundTasks,
    document: UploadFile = File(...),
):
    return await process_document(background_tasks, document)


@app.delete("/api/documents/{session_id}")
async def delete_document(session_id: str):
    session = document_sessions.get(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Document session not found.")
    if session.is_processing:
        raise HTTPException(status_code=409, detail="Document indexing is still in progress.")
    document_sessions.pop(session_id, None)
    return {"deleted": True, "session_id": session_id}


@app.post("/api/ideation")
async def create_research_ideation(request: IdeationRequest):
    try:
        return await run_in_threadpool(
            generate_research_ideation,
            request.topic.strip(),
            request.domain.strip(),
        )
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Ideation failed: {exc}") from exc


@app.post("/api/search/hybrid")
async def hybrid_search(request: HybridSearchRequest):
    requested_ids: list[str] = []
    for sid in [*request.session_ids, request.session_id]:
        if sid and sid not in requested_ids:
            requested_ids.append(sid)

    local_lists: list[list[dict]] = []
    local_count = 0
    for sid in requested_ids:
        session = document_sessions.get(sid)
        if not session or session.index is None or session.processing_error:
            continue
        try:
            relevant_chunks = await run_in_threadpool(
                retrieve_chunks,
                request.query,
                get_embeddings(),
                session.index,
                session.chunks,
                request.max_results,
            )
            session_results = [
                {
                    "source_type": "local",
                    "session_id": sid,
                    "filename": session.filename,
                    "text": chunk,
                    "citation": f"[{session.filename}, n.d.]",
                }
                for chunk in relevant_chunks
            ]
            if session_results:
                local_lists.append(session_results)
                local_count += len(session_results)
        except Exception as exc:
            logger.warning("Local hybrid search failed for session %s: %s", sid, exc)

    web_results: list[dict] = []
    try:
        web_results = await run_in_threadpool(
            TavilySearchService().search,
            request.query,
            request.max_results,
        )
    except ValueError as exc:
        logger.warning("Tavily search unavailable: %s", exc)
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Web search failed: {exc}") from exc

    normalized_web = [
        {
            "source_type": "web",
            "title": result.get("title"),
            "url": result.get("url"),
            "domain": result.get("url", "").split("/")[2] if result.get("url") else "",
            "content": result.get("content") or result.get("raw_content") or "",
            "citation": f"[{result.get('title') or result.get('url') or 'Web source'}, n.d.]",
        }
        for result in web_results
    ]

    fused = reciprocal_rank_fusion([*local_lists, normalized_web])
    return {
        "query": request.query,
        "results": fused,
        "local_count": local_count,
        "web_count": len(normalized_web),
    }


@app.post("/api/search/followup")
async def hybrid_search_followup(request: HybridFollowupRequest):
    question = request.question.strip()
    if not question:
        raise HTTPException(status_code=422, detail="Question cannot be blank.")
    try:
        answer = await run_in_threadpool(
            answer_research_followup,
            question,
            [source.model_dump(exclude_none=True) for source in request.context],
            [message.model_dump() for message in request.history],
        )
    except ResourceExhausted as exc:
        raise HTTPException(
            status_code=429,
            detail="Gemini API quota exhausted. Wait for the quota to reset and try again.",
        ) from exc
    except (DeadlineExceeded, ServiceUnavailable) as exc:
        raise HTTPException(
            status_code=503,
            detail="Gemini is temporarily unavailable. Try again shortly.",
        ) from exc
    except Exception as exc:
        logger.exception("Hybrid-search follow-up failed")
        raise HTTPException(
            status_code=503,
            detail=f"Could not answer the follow-up question: {exc}",
        ) from exc
    return {"answer": answer}


@app.post("/api/paper/generate")
async def generate_paper(request: PaperGenerateRequest):
    try:
        paper = await run_in_threadpool(
            generate_paper_sections,
            request.title,
            request.outline,
            request.context,
        )
        return {"title": request.title, "paper": paper}
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Paper generation failed: {exc}") from exc


@app.post("/api/paper/export")
async def export_paper(request: PaperExportRequest):
    target_format = "markdown" if request.format == "md" else request.format
    if target_format == "tex":
        target_format = "latex"
    if target_format == "markdown":
        content = build_markdown(request.title, request.paper).encode("utf-8")
        media_type = "text/markdown"
        filename = "research-paper.md"
    elif target_format == "latex":
        content = build_latex(request.title, request.paper).encode("utf-8")
        media_type = "application/x-latex"
        filename = "research-paper.tex"
    elif target_format == "docx":
        content = export_docx(request.title, request.paper)
        media_type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        filename = "research-paper.docx"
    elif target_format == "pdf":
        content = export_pdf(request.title, request.paper)
        media_type = "application/pdf"
        filename = "research-paper.pdf"
    else:
        raise HTTPException(status_code=400, detail="Unsupported export format.")

    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
