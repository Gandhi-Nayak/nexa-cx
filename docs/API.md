# NEXA CX API

Base URL through gateway: `http://localhost:3000/api`

## Authentication

### POST /auth/login

Request:

```json
{
  "email": "admin@example.com",
  "password": "Admin123!"
}
```

Response:

```json
{
  "access_token": "...",
  "token_type": "bearer"
}
```

Use:

`Authorization: Bearer <token>`

## POST /messages

Example:

```json
{
  "customer_external_id": "CUST-10293",
  "customer_name": "Rahul Sharma",
  "customer_email": "rahul@example.com",
  "channel": "webchat",
  "text": "My order is late and this is the third time I contacted support."
}
```

The endpoint runs the complete AI processing pipeline.

## GET /customers

Returns tenant-scoped Customer 360 records.

## GET /conversations

Returns tenant-scoped conversations.

## GET /conversations/{id}

Returns:
- conversation
- customer
- messages
- latest AI insight

## GET /health

Returns service health.

## GET /metrics

Returns Prometheus metrics.
