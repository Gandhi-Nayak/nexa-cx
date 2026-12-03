from typing import Any
import chromadb
from .config import settings


_client = chromadb.HttpClient(host=settings.chroma_host, port=settings.chroma_port)
_collection = _client.get_or_create_collection(name=settings.chroma_collection)


def add_document(doc_id: str, text: str, metadata: dict[str, Any]):
    _collection.upsert(ids=[doc_id], documents=[text], metadatas=[metadata])


def search_knowledge(query: str, k: int = 3) -> list[dict[str, Any]]:
    if _collection.count() == 0:
        return []
    result = _collection.query(query_texts=[query], n_results=min(k, _collection.count()))
    docs = result.get("documents", [[]])[0]
    ids = result.get("ids", [[]])[0]
    metas = result.get("metadatas", [[]])[0]
    return [
        {"id": ids[i], "text": docs[i], "metadata": metas[i] if metas else {}}
        for i in range(len(docs))
    ]
