"""
services/chatbot/__init__.py
-----------------------------
Package chatbot — exporte ChatbotService comme point d'entrée unique.

Structure du package :
  schema.py    → DW_SCHEMA   (définition des tables & jointures)
  few_shots.py → FEW_SHOTS   (exemples d'entraînement par catégorie)
  prompt.py    → SQL_RULES + SYSTEM_PROMPT (assemblage final)
  service.py   → ChatbotService + _extract_json + _fix_aliases
"""

from .service import ChatbotService

__all__ = ["ChatbotService"]

