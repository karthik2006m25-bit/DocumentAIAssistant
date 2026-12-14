import os
import logging

from dotenv import load_dotenv
from langchain_google_genai import GoogleGenerativeAIEmbeddings

load_dotenv()

logger = logging.getLogger(__name__)


def _create_embeddings_client():
    api_key = os.getenv("GOOGLE_API_KEY") or os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError(
            "Missing Google API key. Set GOOGLE_API_KEY or GEMINI_API_KEY."
        )

    return GoogleGenerativeAIEmbeddings(
        model=os.getenv("GEMINI_EMBEDDING_MODEL", "gemini-embedding-001"),
        google_api_key=api_key,
    )


embeddings = None


def get_embeddings():
    global embeddings
    if embeddings is None:
        embeddings = _create_embeddings_client()
    return embeddings


def create_embeddings(chunks):
    return get_embeddings().embed_documents(chunks)