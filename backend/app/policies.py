import re

POLICIES = {'refund-policy': 'Refunds are eligible when the transaction is successfully captured and the order meets the return policy. High-risk or exception refunds require human approval.', 'delivery-policy': 'Standard delivery SLA is business-defined. If a shipment breaches the configured SLA, agents may escalate to logistics. Compensation requires policy approval.', 'payment-policy': 'Payment status must be verified against the payment gateway before confirming success, failure, or refund status.', 'technical-policy': 'Technical issues should use the approved troubleshooting procedure. Escalate unresolved or high-impact incidents.'}

def match_articles(query, articles):
    terms = set(re.findall(r"\w+", query.casefold())) - {"the", "a", "an", "is", "i", "my", "to", "on", "and", "for", "in"}
    ranked = []
    for article in articles:
        title = set(re.findall(r"\w+", article.title.casefold()))
        body = set(re.findall(r"\w+", article.text.casefold()))
        score = 4 * len(terms & title) + len(terms & body)
        if score:
            ranked.append((score, article))
    ranked.sort(key=lambda item: item[0], reverse=True)
    return [
        {"id": f"article-{item.id}", "text": item.text,
         "metadata": {"title": item.title, "source": f"article-{item.id}"}}
        for _, item in ranked[:3]
    ]
