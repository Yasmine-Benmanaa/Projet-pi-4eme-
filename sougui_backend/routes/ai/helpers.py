"""
routes/ai/helpers.py
--------------------
Fonctions utilitaires partagées entre tous les modules IA :
  _call_ollama      — appel générique à l'API Ollama /api/chat
  _extract_json     — extraction robuste d'un JSON depuis la réponse brute
  _resize_image     — redimensionnement de l'image pour LLaVA
  _get_dw_context   — résumé des données DW (top produits + catégories)
"""

import base64
import io
import json
import re
import requests
import logging
from flask import current_app
from config.database import query_df

logger = logging.getLogger(__name__)


def _call_ollama(messages: list, model: str, stream: bool = False,
                 temperature: float = 0.2, num_predict: int = 2048) -> str:
    """
    Appel générique à l'API Ollama /api/chat (texte ou vision).
    num_predict : nb max de tokens à générer (défaut 2048 pour éviter la troncature JSON).
    """
    ollama_url = current_app.config.get("OLLAMA_URL", "http://localhost:11434")
    payload = {
        "model": model,
        "messages": messages,
        "stream": stream,
        "options": {
            "temperature": temperature,
            "num_predict": num_predict,
        },
    }
    resp = requests.post(
        f"{ollama_url}/api/chat",
        json=payload,
        timeout=180,
    )
    resp.raise_for_status()
    return resp.json()["message"]["content"].strip()


def _extract_json(raw: str) -> dict:
    """Extrait un JSON même si le modèle ajoute du texte autour."""
    cleaned = re.sub(r"```json\s*|```\s*", "", raw).strip()
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        m = re.search(r"\{[\s\S]*\}", cleaned)
        if m:
            try:
                return json.loads(m.group())
            except Exception:
                pass
    logger.warning("JSON parse failed. Raw: %s", raw[:300])
    return {}


def _resize_image(img_bytes: bytes, max_size: int = 800) -> bytes:
    """
    Redimensionne l'image à max_size px sur le côté le plus long.
    LLaVA est plus précis avec des images de taille raisonnable (≤ 800px).
    Retourne les bytes JPEG redimensionnés.
    """
    try:
        from PIL import Image
        img = Image.open(io.BytesIO(img_bytes))
        img.thumbnail((max_size, max_size), Image.LANCZOS)
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=90)
        logger.debug("Image redimensionnée : %s → %s", img.size, (max_size, max_size))
        return buf.getvalue()
    except Exception as e:
        logger.warning("Resize ignoré (%s) — image brute envoyée", e)
        return img_bytes


def _get_dw_context() -> str:
    """Résumé des données DW pour enrichir les prompts."""
    try:
        top = query_df("""
            SELECT dim_produit.nom, dim_produit.categorie,
                   COUNT(fact_ventes.pk_vente) AS nb_ventes,
                   ROUND(AVG(fact_ventes.montant_ttc)::numeric,2) AS prix_moyen
            FROM fact_ventes
            JOIN dim_produit ON fact_ventes.fk_produit = dim_produit.id_produit
            GROUP BY dim_produit.nom, dim_produit.categorie
            ORDER BY nb_ventes DESC LIMIT 10
        """)
        cats = query_df("""
            SELECT dim_produit.categorie, COUNT(fact_ventes.pk_vente) AS nb_ventes
            FROM fact_ventes
            JOIN dim_produit ON fact_ventes.fk_produit = dim_produit.id_produit
            GROUP BY dim_produit.categorie ORDER BY nb_ventes DESC
        """)
        return (
            f"Top 10 produits vendus:\n{top.to_string(index=False)}\n\n"
            f"Ventes par catégorie:\n{cats.to_string(index=False)}"
        )
    except Exception as e:
        return f"(données DW indisponibles: {e})"

