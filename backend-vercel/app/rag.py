import re


from .policies import POLICIES


def search_knowledge(query: str, k: int = 3) -> list[dict]:
    keywords = set(re.findall(r'\w+', query.lower()))
    def relevance(item):
        doc_id, text = item
        title = set(doc_id.split('-')) - {'policy'}
        return 4 * len(keywords & title) + len(keywords & set(re.findall(r'\w+', text.lower())))
    ranked = sorted(POLICIES.items(), key=relevance, reverse=True)
    return [{"id": doc_id, "text": text, "metadata": {"source": doc_id, "version": "1.0"}}
            for doc_id, text in ranked[:k]]
