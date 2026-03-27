"""
services/chatbot/service.py
----------------------------
Logique principale du chatbot BI :
  - _extract_json  : parsing robuste de la réponse brute du LLM
  - ChatbotService : orchestration LLM → SQL → résultats
"""

import json
import logging
import re

import requests
from flask import current_app

from config.database import query_df
from .prompt import SYSTEM_PROMPT

logger = logging.getLogger(__name__)


# ── Helpers ───────────────────────────────────────────────────────────────────

def _extract_json(raw: str) -> dict:
    """Robustly extract JSON from LLM output, handling fences, prose, bad newlines."""
    cleaned = re.sub(r"```json\s*|```\s*", "", raw).strip()

    # 1. Direct parse (happy path)
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        pass

    # 2. Find first { ... } block
    match = re.search(r"\{[\s\S]*\}", cleaned)
    if match:
        candidate = match.group()
        try:
            return json.loads(candidate)
        except json.JSONDecodeError:
            # 3. Fix unescaped newlines inside string values
            fixed = re.sub(r'(?<!\\)\n', ' ', candidate)
            try:
                return json.loads(fixed)
            except json.JSONDecodeError:
                pass

    logger.warning("LLM JSON parse failed. Raw output:\n%s", raw)
    return {}


# ── Service ───────────────────────────────────────────────────────────────────

class ChatbotService:
    def __init__(self):
        self._history = []

    # ── Public API ────────────────────────────────────────────────────────────

    def answer(self, question: str) -> dict:
        ollama_url   = current_app.config.get("OLLAMA_URL",   "http://localhost:11434")
        ollama_model = current_app.config.get("OLLAMA_MODEL", "llama3.2")

        payload = {
            "model": ollama_model,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user",   "content": question}
            ],
            "stream": False,
            "options": {"temperature": 0.0}  # 0 = déterministe → meilleure sortie JSON
        }

        # ── Step 1 : appel Ollama ─────────────────────────────────────────────
        try:
            resp = requests.post(
                f"{ollama_url}/api/chat",
                json=payload,
                timeout=120
            )
            resp.raise_for_status()
            raw = resp.json()["message"]["content"].strip()
            logger.debug("LLM raw: %s", raw)

        except requests.exceptions.ConnectionError:
            return self._error_response(question, "Ollama n'est pas démarré. Lancez 'ollama serve'.")
        except Exception as exc:
            return self._error_response(question, f"Erreur Ollama : {exc}")

        # ── Step 2 : parsing JSON ─────────────────────────────────────────────
        llm_result = _extract_json(raw)

        if not llm_result:
            return self._error_response(
                question,
                f"Le modèle n'a pas retourné de JSON valide. Réponse reçue : {raw[:400]}"
            )

        sql            = llm_result.get("sql", "").strip()
        interpretation = llm_result.get("interpretation", "")
        recommendation = llm_result.get("recommendation", "")

        # ── Step 3 : exécution SQL ────────────────────────────────────────────
        data, error = [], None

        if sql:
            sql_stripped = sql.strip().lstrip("(").upper()
            forbidden = ("INSERT", "UPDATE", "DELETE", "DROP", "ALTER",
                         "CREATE", "TRUNCATE", "GRANT", "REVOKE")
            if not sql_stripped.startswith("SELECT") or any(kw in sql_stripped for kw in forbidden):
                error = "Seules les requêtes SELECT sont autorisées. Cette requête a été bloquée pour des raisons de sécurité."
                sql = ""
            else:
                try:
                    sql  = self._fix_aliases(sql)
                    df   = query_df(sql)
                    data = df.to_dict(orient="records")
                except Exception as exc:
                    error = str(exc)
                    logger.error("SQL error [%s]: %s", sql, exc)
        else:
            error = "Aucune requête SQL générée par le modèle."

        result = {
            "question":       question,
            "sql":            sql,
            "data":           data,
            "interpretation": interpretation or "Voici les résultats.",
            "recommendation": recommendation,
            "error":          error
        }

        self._history.append({"question": question, "answer": interpretation})
        if len(self._history) > 20:
            self._history.pop(0)

        return result

    def get_history(self):
        return self._history

    # ── Private helpers ───────────────────────────────────────────────────────

    def _fix_aliases(self, sql: str) -> str:
        """Replace undefined short aliases with full table names."""
        alias_map = {
            "dim_produit":           ["p", "dp"],
            "dim_client":            ["c", "dc"],
            "dim_fournisseur":       ["f", "df"],
            "dim_localisation":      ["l", "dl"],
            "dim_temp":              ["t", "dt"],
            "dim_type_vente":        ["tv"],
            "dim_methode_livraison": ["ml"],
            "dim_mode_paiement":     ["mp"],
            "dim_motif":             ["mo"],
            "fact_ventes":           ["fv"],
            "fact_livraison":        ["fl"],
            "fact_reclamation":      ["fr"],
            "fact_achat":            ["fa"],
        }
        for table, aliases in alias_map.items():
            for alias in aliases:
                defined = re.search(
                    rf"(?:FROM|JOIN)\s+{re.escape(table)}\s+(?:AS\s+)?{re.escape(alias)}\b",
                    sql, re.IGNORECASE
                )
                if not defined:
                    sql = re.sub(rf"\b{re.escape(alias)}\.", f"{table}.", sql)
        return sql

    def _error_response(self, question: str, message: str) -> dict:
        return {
            "question":       question,
            "sql":            "",
            "data":           [],
            "interpretation": "",
            "recommendation": "",
            "error":          message
        }

