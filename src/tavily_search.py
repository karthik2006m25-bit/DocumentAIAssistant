import os
from typing import Optional

from tavily import TavilyClient


class TavilySearchService:
    def __init__(self, api_key: Optional[str] = None):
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
            include_raw_content=False,
        )
        return response.get("results", [])


def search_tavily(
    query: str,
    search_depth: str = "advanced",
    max_results: int = 5,
) -> list[dict]:
    service = TavilySearchService()
    response = service.client.search(
        query=query,
        search_depth=search_depth,
        max_results=max_results,
        include_answer=True,
        include_raw_content=False,
    )
    return response.get("results", [])
