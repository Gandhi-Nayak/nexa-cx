"""
Provider-neutral channel adapters.

Replace the methods below with verified provider SDK/API calls in production.
The API layer remains independent of any specific vendor.
"""


class WhatsAppAdapter:
    def send(self, recipient: str, text: str) -> dict:
        return {"channel": "whatsapp", "recipient": recipient, "text": text, "status": "adapter-demo"}


class EmailAdapter:
    def send(self, recipient: str, subject: str, text: str) -> dict:
        return {"channel": "email", "recipient": recipient, "subject": subject, "text": text, "status": "adapter-demo"}


class WebChatAdapter:
    def send(self, session_id: str, text: str) -> dict:
        return {"channel": "webchat", "session_id": session_id, "text": text, "status": "adapter-demo"}


class VoiceAdapter:
    async def transcribe(self, audio_bytes: bytes) -> str:
        # Connect a real speech-to-text provider here.
        return "[voice transcription adapter not configured]"


class SocialAdapter:
    def send(self, conversation_id: str, text: str) -> dict:
        return {"channel": "social", "conversation_id": conversation_id, "text": text, "status": "adapter-demo"}
