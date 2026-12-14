import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
VECTOR_STORE_DIR = Path(os.getenv("VECTOR_STORE_DIR", "./faiss_index"))
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", "./data/uploads"))
PORT = int(os.getenv("PORT", "8000"))

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
TAVILY_API_KEY = os.getenv("TAVILY_API_KEY")
