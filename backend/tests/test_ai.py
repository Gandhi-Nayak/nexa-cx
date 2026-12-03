from app.ai import classify_intent, classify_sentiment, urgency_score, redact_pii


def test_intent():
    assert classify_intent("Where is my order?") in {"order_tracking", "delivery_delay"}


def test_sentiment():
    sentiment, emotion = classify_sentiment("This is unacceptable and still not fixed")
    assert sentiment == "negative"
    assert emotion in {"anger", "frustration"}


def test_pii():
    redacted = redact_pii("Email me at test@example.com")
    assert "[EMAIL]" in redacted
