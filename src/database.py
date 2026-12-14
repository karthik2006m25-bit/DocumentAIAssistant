import os
import logging

from dotenv import load_dotenv
from supabase import create_client

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

logger = logging.getLogger(__name__)


def _get_supabase():
    if not SUPABASE_URL or not SUPABASE_KEY:
        return None

    try:
        return create_client(SUPABASE_URL, SUPABASE_KEY)
    except Exception as exc:
        logger.warning("Could not initialize Supabase: %s", exc)
        return None


supabase = _get_supabase()


def save_message(session_id, role, message):
    if supabase is None:
        return

    try:
        supabase.table("conversations").insert({
            "session_id": session_id,
            "role": role,
            "message": message
        }).execute()
    except Exception as exc:
        logger.warning("Could not save conversation message: %s", exc)

def save_query(session_id, role, message):
    if supabase is None:
        return

    try:
        supabase.table("queries").insert({
            "session_id": session_id,
            "role": role,
            "message": message
        }).execute()
    except Exception as exc:
        logger.warning("Could not save query: %s", exc)

def save_response(session_id, role, message):
    if supabase is None:
        return

    try:
        supabase.table("responses").insert({
            "session_id": session_id,
            "role": role,
            "message": message
        }).execute()
    except Exception as exc:
        logger.warning("Could not save response: %s", exc)
      

def get_conversation(session_id):
    if supabase is None:
        return []

    try:
        response = (
            supabase
            .table("conversations")
            .select("*")
            .eq("session_id", session_id)
            .order("created_at")
            .execute()
        )
        return response.data
    except Exception as exc:
        logger.warning("Could not load conversation: %s", exc)
        return []