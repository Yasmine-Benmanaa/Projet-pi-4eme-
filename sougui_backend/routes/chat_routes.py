from flask import Blueprint, jsonify, request
from services.chatbot_service import ChatbotService

chat_bp = Blueprint("chat", __name__)
_bot = None


def get_bot():
    global _bot
    if _bot is None:
        _bot = ChatbotService()
    return _bot


@chat_bp.route("/message", methods=["POST"])
def message():
    """
    POST /api/chat/message
    Body: { "question": "Quel est le CA total en 2025 ?" }
    Returns: { "answer": "...", "sql": "...", "data": [...] }

    This endpoint:
      1. Sends the user question to the LLM
      2. LLM generates SQL targeting the Data Warehouse
      3. SQL is executed against the DB
      4. LLM formats the final answer with value + interpretation + recommendation
    """
    body = request.get_json(silent=True) or {}
    question = body.get("question", "").strip()

    if not question:
        return jsonify({"error": "Le champ 'question' est requis."}), 400

    try:
        result = get_bot().answer(question)
        return jsonify(result)
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500


@chat_bp.route("/history", methods=["GET"])
def history():
    """GET /api/chat/history — return the last N questions asked (in-memory for now)."""
    return jsonify(get_bot().get_history())
