import numpy as np
import os


def reciprocal_rank_fusion(result_lists: list[list[dict]], k: int = 60) -> list[dict]:
    """Fuse ranked results using Reciprocal Rank Fusion (RRF)."""
    scores: dict[str, float] = {}
    records: dict[str, dict] = {}

    for results in result_lists:
        for rank, result in enumerate(results, start=1):
            if result.get("url"):
                identity = str(result["url"])
            elif result.get("source_type") == "local":
                identity = f"local:{result.get('filename', '')}:{result.get('text') or result.get('content') or ''}"
            else:
                identity = str(
                    result.get("source")
                    or result.get("filename")
                    or result.get("text")
                    or result.get("content")
                    or ""
                )
            if not identity:
                continue
            scores[identity] = scores.get(identity, 0.0) + 1.0 / (k + rank)
            records.setdefault(identity, result)

    fused = []
    for identity, score in sorted(scores.items(), key=lambda item: item[1], reverse=True):
        record = dict(records[identity])
        record["rrf_score"] = score
        fused.append(record)
    return fused


def retrieve_chunks(query, embedding_model, index, chunks, k=3):
    # Convert the user's question into an embedding
    query_vector = embedding_model.embed_query(query)

    # Convert to NumPy array
    query_vector = np.array([query_vector]).astype("float32")

    # Search FAISS for the k closest vectors
    _, indices = index.search(query_vector, k)

    # Get the corresponding chunks
    relevant_chunks = []

    for i in indices[0]:
        if i != -1:
            relevant_chunks.append(chunks[i])

    return relevant_chunks