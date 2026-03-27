"""
services/chatbot_service.py
----------------------------
Point d'entrée maintenu pour la rétrocompatibilité avec chat_routes.py.
La logique est maintenant divisée dans le package services/chatbot/ :

  services/chatbot/schema.py    → DW_SCHEMA
  services/chatbot/few_shots.py → FEW_SHOTS
  services/chatbot/prompt.py    → SQL_RULES + SYSTEM_PROMPT
  services/chatbot/service.py   → ChatbotService
"""

from .chatbot import ChatbotService  # noqa: F401 — re-export