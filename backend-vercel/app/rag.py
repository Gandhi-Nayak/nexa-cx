import re


POLICIES = {'refund-policy': 'Refunds are eligible when the transaction is successfully captured and the order meets the return policy. High-risk or exception refunds require human approval.', 'delivery-policy': 'Standard delivery SLA is business-defined. If a shipment breaches the configured SLA, agents may escalate to logistics. Compensation requires policy approval.', 'payment-policy': 'Payment status must be verified against the payment gateway before confirming success, failure, or refund status.', 'technical-policy': 'Technical issues should use the approved troubleshooting procedure. Escalate unresolved or high-impact incidents.'}


def search_knowledge(query: str, k: int = 3) -> list[dict]:
    keywords = set(re.findall(r'\w+', query.lower()))
    def relevance(item):
        doc_id, text = item
        title = set(doc_id.split('-')) - {'policy'}
        return 4 * len(keywords & title) + len(keywords & set(re.findall(r'\w+', text.lower())))
    ranked = sorted(POLICIES.items(), key=relevance, reverse=True)
    return [{"id": doc_id, "text": text, "metadata": {"source": doc_id, "version": "1.0"}}
            for doc_id, text in ranked[:k]]
