from .db import init_db, SessionLocal
from .models import Tenant, User
from .security import hash_password
from .rag import add_document


def seed():
    init_db()
    db = SessionLocal()
    try:
        tenant = db.query(Tenant).filter_by(name="NEXA Demo Tenant").first()
        if not tenant:
            tenant = Tenant(name="NEXA Demo Tenant")
            db.add(tenant)
            db.flush()

        user = db.query(User).filter_by(email="admin@example.com").first()
        if not user:
            user = User(
                tenant_id=tenant.id,
                name="Priya",
                email="admin@example.com",
                password_hash=hash_password("Admin123!"),
                role="admin",
            )
            db.add(user)
        db.commit()

        docs = [
            ("refund-policy", "Refunds are eligible when the transaction is successfully captured and the order meets the return policy. High-risk or exception refunds require human approval."),
            ("delivery-policy", "Standard delivery SLA is business-defined. If a shipment breaches the configured SLA, agents may escalate to logistics. Compensation requires policy approval."),
            ("payment-policy", "Payment status must be verified against the payment gateway before confirming success, failure, or refund status."),
            ("technical-policy", "Technical issues should use the approved troubleshooting procedure. Escalate unresolved or high-impact incidents."),
        ]
        for doc_id, text in docs:
            add_document(doc_id, text, {"source": doc_id, "version": "1.0"})
        print("Seed complete")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
