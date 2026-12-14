import os
import json
import re

from dotenv import load_dotenv
from langchain_google_genai import ChatGoogleGenerativeAI



# Load environment variables
load_dotenv()

llm = None


def _create_llm():
    api_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if not api_key:
        raise RuntimeError(
            "Missing Gemini API key. Set GEMINI_API_KEY or GOOGLE_API_KEY."
        )

    return ChatGoogleGenerativeAI(
        model=os.getenv("GEMINI_MODEL", "gemini-3.1-flash-lite"),
        google_api_key=api_key,
        request_timeout=int(os.getenv("GEMINI_REQUEST_TIMEOUT", "60")),
        retries=int(os.getenv("GEMINI_RETRIES", "1")),
        api_transport=os.getenv("GEMINI_API_TRANSPORT", "rest"),
    )


# ==========================================
# Generate Answer
# ==========================================

def generate_answer(question, relevant_chunks):
    """
    Generate an answer using Gemini 3.6 Flash
    based only on retrieved PDF chunks.
    """
    global llm
    if llm is None:
        llm = _create_llm()

    # Combine retrieved chunks
    context = "\n\n".join(relevant_chunks)

    # Prompt
    prompt = f"""
You are an AI PDF Assistant created by Karthik Manoj.

Your job is to answer the user's question
using provided in the pdf.

Do NOT use outside knowledge.

If the answer cannot be found in the
provided context, respond:

"I couldn't find the answer in the uploaded document."

Keep the answer clear, accurate, and concise.

================ PDF CONTEXT ================

{context}

================ USER QUESTION ================

{question}

================ ANSWER ================
"""

    # Send request to Gemini 3.6 Flash
    response = llm.invoke(prompt)

    # Get response content
    content = response.content

    # ==========================================
    # Handle structured response
    # ==========================================

    if isinstance(content, list):

        text_parts = []

        for item in content:

            if isinstance(item, dict):

                if item.get("type") == "text":
                    text_parts.append(
                        item.get("text", "")
                    )

            elif isinstance(item, str):

                text_parts.append(item)

        return "".join(text_parts).strip()

    # ==========================================
    # Normal string response
    # ==========================================

    return str(content).strip()


def generate_research_ideation(topic: str, domain: str) -> dict:
    """Generate research subtopics, questions, and a paper outline."""
    global llm
    if llm is None:
        llm = _create_llm()

    prompt = f"""
You are an academic research assistant. Write in a formal academic tone.
Given the research topic and domain below, return strict valid JSON only.

Use this schema:
{{
  "subtopics": ["..."],
  "research_questions": ["..."],
  "outline": [
    {{"title": "Abstract", "description": "..."}},
    {{"title": "Introduction", "description": "..."}},
    {{"title": "Literature Review", "description": "..."}},
    {{"title": "Methodology", "description": "..."}},
    {{"title": "Findings", "description": "..."}},
    {{"title": "Conclusion", "description": "..."}},
    {{"title": "References", "description": "..."}}
  ]
}}

Topic: {topic}
Domain: {domain}
"""
    response = llm.invoke(prompt)
    content = response.content
    if isinstance(content, list):
        content = "".join(
            item.get("text", "") if isinstance(item, dict) else str(item)
            for item in content
        )

    text = str(content).strip()
    match = re.search(r"\{.*\}", text, re.DOTALL)
    if not match:
        raise ValueError("The language model returned invalid ideation JSON.")
    data = json.loads(match.group(0))
    if not isinstance(data.get("subtopics"), list):
        raise ValueError("The language model returned an invalid subtopics list.")
    if not isinstance(data.get("research_questions"), list):
        raise ValueError("The language model returned an invalid research questions list.")
    if not isinstance(data.get("outline"), list):
        raise ValueError("The language model returned an invalid outline.")
    return data


def generate_paper_sections(title: str, outline: list, context: list) -> dict:
    """Draft a structured paper with tracked local and web citations."""
    global llm
    if llm is None:
        llm = _create_llm()

    context_text = "\n\n".join(
        f"[Source {index + 1}: {item.get('citation') or item.get('filename') or item.get('url') or item.get('domain') or 'Unknown'}]\n"
        f"{item.get('text') or item.get('content') or item.get('snippet') or ''}"
        for index, item in enumerate(context)
    )
    outline_text = "\n".join(
        f"- {item if isinstance(item, str) else item.get('title', '')}"
        for item in outline
    )

    prompt = f"""
You are an academic research writer. Write in a formal academic tone.
Use only the supplied context. Do not invent facts or sources.
For local document sources use citations like [Author, Year].
For web sources use citations like [Source Domain/Title, Year].
Where source year or author is unavailable, use [Source Name, n.d.]
Return strict valid JSON only, with section names as keys and body text as values.
Include: Abstract, Introduction, Literature Review, Methodology, Findings, Conclusion, References.

Title: {title}

Outline:
{outline_text}

Context:
{context_text}
"""
    response = llm.invoke(prompt)
    content = response.content
    if isinstance(content, list):
        content = "".join(
            item.get("text", "") if isinstance(item, dict) else str(item)
            for item in content
        )

    text = str(content).strip()
    match = re.search(r"\{.*\}", text, re.DOTALL)
    if not match:
        raise ValueError("The language model returned invalid paper JSON.")
    data = json.loads(match.group(0))
    if not isinstance(data, dict):
        raise ValueError("The language model returned an invalid paper object.")
    return data


def answer_research_followup(question: str, context: list[dict], history: list[dict]) -> str:
    """Answer a follow-up using only the current hybrid-search sources."""
    global llm
    if llm is None:
        llm = _create_llm()

    sources = "\n\n".join(
        f"Source {index + 1} ({item.get('citation') or item.get('title') or item.get('filename') or item.get('url') or 'Unknown'}):\n"
        f"{item.get('text') or item.get('content') or ''}"
        for index, item in enumerate(context)
    )
    conversation = "\n".join(
        f"{item['role'].upper()}: {item['content']}" for item in history
    )
    prompt = f"""
You are an AI research assistant. Answer the user's follow-up using only the
provided search sources and conversation. Do not invent facts or citations.
When making a factual claim, cite its source using the citation label provided
with that source. If the sources do not contain the answer, say so clearly.
Write a concise, useful answer.

Search sources:
{sources}

Conversation so far:
{conversation}

Follow-up question:
{question}
"""
    response = llm.invoke(prompt)
    content = response.content
    if isinstance(content, list):
        content = "".join(
            item.get("text", "") if isinstance(item, dict) else str(item)
            for item in content
        )
    return str(content).strip()
