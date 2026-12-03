class CRMAdapter:
    def update_customer(self, customer_id: str, fields: dict) -> dict:
        return {"system": "crm", "customer_id": customer_id, "fields": fields, "status": "adapter-demo"}


class TicketingAdapter:
    def create_ticket(self, customer_id: str, reason: str, priority: str) -> dict:
        return {
            "system": "ticketing",
            "customer_id": customer_id,
            "reason": reason,
            "priority": priority,
            "status": "adapter-demo",
        }


class OrderAdapter:
    def get_tracking(self, order_id: str) -> dict:
        return {"order_id": order_id, "status": "adapter-demo", "tracking": "not-connected"}
