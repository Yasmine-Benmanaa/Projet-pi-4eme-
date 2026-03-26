"""
routes/ai_routes.py
-------------------
3 endpoints créatifs :
  POST /api/ai/analyse-image   — upload photo produit → score + prédiction
  GET  /api/ai/tendances        — tendances marché tunisien (web search Anthropic)
  GET  /api/ai/suggestions      — top 5 idées de nouveaux produits à vendre
"""

import base64
import json
import re
import requests
import logging
from flask import Blueprint, jsonify, request, current_app
from config.database import query_df

logger = logging.getLogger(__name__)
ai_bp = Blueprint("ai", __name__)


# ─── helpers ──────────────────────────────────────────────────────────────────

def _anthropic_headers():
    """Headers communs pour l'API Anthropic."""
    api_key = current_app.config.get("ANTHROPIC_API_KEY", "")
    return {
        "x-api-key": api_key,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
    }


def _call_claude(messages: list, system: str, tools: list = None,
                 model: str = "claude-opus-4-5", max_tokens: int = 1024) -> str:
    """Appel générique à l'API Anthropic /v1/messages."""
    body = {
        "model": model,
        "max_tokens": max_tokens,
        "system": system,
        "messages": messages,
    }
    if tools:
        body["tools"] = tools
    resp = requests.post(
        "https://api.anthropic.com/v1/messages",
        headers=_anthropic_headers(),
        json=body,
        timeout=60,
    )
    resp.raise_for_status()
    data = resp.json()
    # Concatène tous les blocs text
    return "".join(
        b.get("text", "") for b in data.get("content", []) if b.get("type") == "text"
    )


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


# ─── 1. Analyse d'image produit ───────────────────────────────────────────────

@ai_bp.route("/analyse-image", methods=["POST"])
def analyse_image():
    """
    Body: multipart/form-data avec champ 'image' (fichier jpg/png)
    Retourne: score 0-100, analyse, recommandations, produits similaires DW
    """
    if "image" not in request.files:
        return jsonify({"error": "Champ 'image' manquant dans la requête."}), 400

    file = request.files["image"]
    if not file.filename:
        return jsonify({"error": "Fichier image vide."}), 400

    # Encode en base64
    img_bytes = file.read()
    img_b64   = base64.standard_b64encode(img_bytes).decode("utf-8")
    mime      = file.content_type or "image/jpeg"

    dw_context = _get_dw_context()

    system = """Tu es un expert en e-commerce artisanal tunisien pour Sougui.TN.
Tu analyses des photos de produits artisanaux et évalues leur potentiel commercial.
Réponds UNIQUEMENT en JSON valide, sans markdown ni texte avant ou après."""

    user_content = [
        {
            "type": "image",
            "source": {"type": "base64", "media_type": mime, "data": img_b64}
        },
        {
            "type": "text",
            "text": f"""Analyse ce produit artisanal et retourne UNIQUEMENT ce JSON :
{{
  "nom_suggere": "nom commercial suggéré",
  "categorie_suggeree": "catégorie probable",
  "score_potentiel": <0-100>,
  "analyse": {{
    "points_forts": ["point1", "point2", "point3"],
    "points_amelioration": ["point1", "point2"],
    "style": "description du style visuel"
  }},
  "prediction_ventes": {{
    "niveau": "faible|moyen|élevé|très élevé",
    "estimation_mensuelle": <nombre estimé de ventes/mois>,
    "prix_recommande": <prix TND suggéré>,
    "justification": "explication courte"
  }},
  "recommandations": ["conseil1", "conseil2", "conseil3"],
  "tendance_marche": "analyse de l'adéquation avec le marché tunisien actuel"
}}

Contexte de notre catalogue actuel (pour calibrer ton analyse) :
{dw_context}"""
        }
    ]

    try:
        raw = _call_claude(
            messages=[{"role": "user", "content": user_content}],
            system=system,
            model="claude-opus-4-5",
            max_tokens=1200
        )
        result = _extract_json(raw)
        if not result:
            return jsonify({"error": "Réponse inattendue du modèle.", "raw": raw[:300]}), 500
        return jsonify(result)

    except requests.exceptions.HTTPError as e:
        logger.error("Anthropic API error: %s", e)
        return jsonify({"error": f"Erreur API Anthropic: {e}"}), 500
    except Exception as e:
        logger.exception("Unexpected error in analyse_image")
        return jsonify({"error": str(e)}), 500


# ─── 2. Tendances marché tunisien ─────────────────────────────────────────────

@ai_bp.route("/tendances", methods=["GET"])
def tendances():
    """
    Utilise Claude + web_search pour récupérer les tendances
    du marché artisanat/cadeaux en Tunisie et les compare avec le DW.
    """
    dw_context = _get_dw_context()

    # Outil web_search Anthropic (tool use)
    tools = [
        {
            "type": "web_search_20250305",
            "name": "web_search"
        }
    ]

    system = """Tu es un analyste marché spécialisé en e-commerce artisanal tunisien.
Tu recherches les tendances actuelles et les compares avec les données internes.
Réponds UNIQUEMENT en JSON valide, sans markdown ni texte avant ou après."""

    prompt = f"""Recherche les tendances actuelles du marché artisanal et cadeaux en Tunisie (2025-2026).
Cherche : "artisanat tunisien tendances 2025", "cadeaux tunisie populaires", "ecommerce artisanat maghreb".

Puis retourne UNIQUEMENT ce JSON :
{{
  "date_analyse": "date d'aujourd'hui",
  "tendances_globales": [
    {{"tendance": "nom", "description": "explication", "opportunite": "comment en profiter", "score_opportunite": <1-10>}}
  ],
  "categories_en_hausse": ["cat1", "cat2", "cat3"],
  "categories_en_baisse": ["cat1", "cat2"],
  "evenements_a_venir": [
    {{"evenement": "nom fête/saison", "date_approx": "mois", "produits_recommandes": ["prod1", "prod2"]}}
  ],
  "analyse_vs_catalogue": "comparaison avec notre catalogue actuel",
  "actions_immediates": ["action1", "action2", "action3"]
}}

Données de notre catalogue pour la comparaison :
{dw_context}"""

    try:
        # Premier appel avec web_search
        body = {
            "model": "claude-opus-4-5",
            "max_tokens": 2048,
            "system": system,
            "tools": tools,
            "messages": [{"role": "user", "content": prompt}]
        }
        resp = requests.post(
            "https://api.anthropic.com/v1/messages",
            headers=_anthropic_headers(),
            json=body,
            timeout=90
        )
        resp.raise_for_status()
        data = resp.json()

        # Récupère le texte final (après tool use éventuel)
        raw = "".join(
            b.get("text", "") for b in data.get("content", [])
            if b.get("type") == "text"
        )

        # Si le modèle a utilisé web_search, il peut y avoir plusieurs tours
        # On fait un second appel avec les résultats tool si nécessaire
        if data.get("stop_reason") == "tool_use":
            tool_results = []
            for block in data.get("content", []):
                if block.get("type") == "tool_use":
                    tool_results.append({
                        "type": "tool_result",
                        "tool_use_id": block["id"],
                        "content": json.dumps(block.get("input", {}))
                    })

            body2 = {
                "model": "claude-opus-4-5",
                "max_tokens": 2048,
                "system": system,
                "tools": tools,
                "messages": [
                    {"role": "user", "content": prompt},
                    {"role": "assistant", "content": data["content"]},
                    {"role": "user", "content": tool_results}
                ]
            }
            resp2 = requests.post(
                "https://api.anthropic.com/v1/messages",
                headers=_anthropic_headers(),
                json=body2,
                timeout=90
            )
            resp2.raise_for_status()
            data2 = resp2.json()
            raw = "".join(
                b.get("text", "") for b in data2.get("content", [])
                if b.get("type") == "text"
            )

        result = _extract_json(raw)
        if not result:
            return jsonify({"error": "Réponse inattendue du modèle.", "raw": raw[:300]}), 500
        return jsonify(result)

    except requests.exceptions.HTTPError as e:
        logger.error("Anthropic API error: %s", e)
        return jsonify({"error": f"Erreur API Anthropic: {e}"}), 500
    except Exception as e:
        logger.exception("Unexpected error in tendances")
        return jsonify({"error": str(e)}), 500


# ─── 3. Suggestions de nouveaux produits ──────────────────────────────────────

@ai_bp.route("/suggestions", methods=["GET"])
def suggestions():
    """
    Analyse les gaps du catalogue + tendances → 5 idées de nouveaux produits
    """
    dw_context = _get_dw_context()

    # Récupère les catégories existantes + produits peu représentés
    try:
        gaps = query_df("""
            SELECT dim_produit.categorie,
                   COUNT(DISTINCT dim_produit.id_produit) AS nb_produits,
                   SUM(fact_ventes.montant_ttc) AS ca_total
            FROM dim_produit
            LEFT JOIN fact_ventes ON dim_produit.id_produit = fact_ventes.fk_produit
            GROUP BY dim_produit.categorie
            ORDER BY ca_total DESC NULLS LAST
        """)
        gaps_str = gaps.to_string(index=False)
    except Exception:
        gaps_str = "(données gaps indisponibles)"

    system = """Tu es un consultant en développement produit pour une boutique artisanale tunisienne en ligne.
Tu identifies des opportunités de marché basées sur les données réelles et les tendances.
Réponds UNIQUEMENT en JSON valide, sans markdown ni texte avant ou après."""

    prompt = f"""Analyse notre catalogue et propose 5 nouvelles idées de produits à fort potentiel.

Données actuelles de notre catalogue :
{dw_context}

Analyse par catégorie (nb produits vs CA) :
{gaps_str}

Retourne UNIQUEMENT ce JSON :
{{
  "suggestions": [
    {{
      "rang": 1,
      "nom_produit": "nom accrocheur",
      "categorie": "catégorie",
      "description": "description commerciale courte",
      "pourquoi": "justification basée sur les données",
      "prix_cible": <prix TND>,
      "score_potentiel": <0-100>,
      "effort_lancement": "faible|moyen|élevé",
      "public_cible": "description du client idéal",
      "saisonnalite": "toute l'année|été|hiver|fêtes",
      "inspirations": ["produit similaire 1", "produit similaire 2"]
    }}
  ],
  "resume_strategique": "synthèse des opportunités principales en 2-3 phrases",
  "categorie_prioritaire": "la catégorie où investir en premier",
  "gap_identifie": "le plus grand manque dans le catalogue actuel"
}}"""

    try:
        raw = _call_claude(
            messages=[{"role": "user", "content": prompt}],
            system=system,
            model="claude-opus-4-5",
            max_tokens=1500
        )
        result = _extract_json(raw)
        if not result:
            return jsonify({"error": "Réponse inattendue du modèle.", "raw": raw[:300]}), 500
        return jsonify(result)

    except requests.exceptions.HTTPError as e:
        logger.error("Anthropic API error: %s", e)
        return jsonify({"error": f"Erreur API Anthropic: {e}"}), 500
    except Exception as e:
        logger.exception("Unexpected error in suggestions")
        return jsonify({"error": str(e)}), 500