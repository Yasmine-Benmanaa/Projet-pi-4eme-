"""
routes/ai_routes.py
-------------------
3 endpoints créatifs :
  POST /api/ai/analyse-image   — upload photo produit → score + prédiction
  GET  /api/ai/tendances        — tendances marché tunisien (llama3.2 via Ollama)
  GET  /api/ai/suggestions      — top 5 idées de nouveaux produits à vendre
"""

import base64
import io
import json
import re
import requests
import logging
from flask import Blueprint, jsonify, request, current_app
from config.database import query_df

logger = logging.getLogger(__name__)
ai_bp = Blueprint("ai", __name__)


# ─── helpers ──────────────────────────────────────────────────────────────────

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
            "num_predict": num_predict,   # ← évite la troncature du JSON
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


# ─── 1. Analyse d'image produit (LLaVA vision + llama3.2 analyse) ─────────────

@ai_bp.route("/analyse-image", methods=["POST"])
def analyse_image():
    """
    Approche 2 étapes pour éviter les hallucinations de LLaVA :
      Étape 1 — LLaVA : description visuelle précise de l'image (tâche simple)
      Étape 2 — llama3.2 : analyse commerciale JSON à partir de la description
    Body: multipart/form-data avec champ 'image' (fichier jpg/png)
    """
    if "image" not in request.files:
        return jsonify({"error": "Champ 'image' manquant dans la requête."}), 400

    file = request.files["image"]
    if not file.filename:
        return jsonify({"error": "Fichier image vide."}), 400

    # ── Préparation de l'image ────────────────────────────────────────────────
    img_bytes = file.read()
    img_bytes = _resize_image(img_bytes, max_size=800)   # optimise LLaVA
    img_b64   = base64.standard_b64encode(img_bytes).decode("utf-8")

    vision_model = current_app.config.get("OLLAMA_VISION_MODEL", "llava")
    text_model   = current_app.config.get("OLLAMA_MODEL", "llama3.2")
    dw_context   = _get_dw_context()

    try:
        # ── Étape 1 : LLaVA décrit l'image (prompt court = moins d'hallucination) ──
        step1_prompt = (
            "Look at this image carefully and describe exactly what you see. "
            "Identify: the type of object/product, its shape, material (ceramic, metal, wood, fabric, etc.), "
            "colors, decorative patterns, size estimate, and any text visible. "
            "Be precise and factual. Answer in French."
        )
        vision_messages = [
            {
                "role": "user",
                "content": step1_prompt,
                "images": [img_b64],
            }
        ]
        description = _call_ollama(
            messages=vision_messages, model=vision_model, temperature=0.1
        )
        logger.info("LLaVA description: %s", description[:300])

        # ── Étape 2 : llama3.2 génère l'analyse commerciale JSON ─────────────────
        step2_prompt = f"""Tu es un expert en e-commerce artisanal tunisien pour Sougui.TN.

Description visuelle du produit (fournie par un modèle de vision) :
\"\"\"{description}\"\"\"

RÈGLES OBLIGATOIRES pour le prix :
- Utilise le prix_moyen de notre catalogue DW (ci-dessous) comme référence principale.
- Fourchettes réalistes du marché artisanal tunisien en ligne :
    Petits accessoires / bijoux        : 15 – 60 TND
    Céramique / poterie / vaisselle    : 25 – 120 TND
    Textiles / fouta / coussin         : 20 – 90 TND
    Sacs / maroquinerie artisanale     : 40 – 150 TND
    Décoration / tableaux              : 30 – 120 TND
    Grandes pièces / meubles           : 100 – 350 TND
- Ne JAMAIS proposer un prix hors de ces fourchettes sans justification solide.
- estimation_mensuelle : entre 5 et 80 ventes/mois (rester réaliste).

En te basant sur la description et ces règles, génère l'analyse commerciale.
Retourne UNIQUEMENT ce JSON valide, sans markdown ni texte avant ou après :
{{
  "nom_suggere": "nom commercial accrocheur basé sur le produit réel décrit",
  "categorie_suggeree": "catégorie e-commerce la plus adaptée",
  "score_potentiel": <entier 0-100>,
  "analyse": {{
    "points_forts": ["point1", "point2", "point3"],
    "points_amelioration": ["point1", "point2"],
    "style": "description du style visuel fidèle à la description"
  }},
  "prediction_ventes": {{
    "niveau": "faible|moyen|élevé|très élevé",
    "estimation_mensuelle": <entier entre 5 et 80>,
    "prix_recommande": <nombre TND dans la fourchette réaliste ci-dessus>,
    "justification": "explication basée sur le produit réel et le prix_moyen du catalogue"
  }},
  "recommandations": ["conseil1", "conseil2", "conseil3"],
  "tendance_marche": "analyse de l'adéquation avec le marché tunisien actuel"
}}

Contexte de notre catalogue (prix_moyen à utiliser comme référence) :
{dw_context}"""

        analysis_messages = [
            {"role": "user", "content": step2_prompt}
        ]
        raw = _call_ollama(
            messages=analysis_messages, model=text_model, temperature=0.1
        )
        logger.debug("llama3.2 raw: %s", raw[:300])

        result = _extract_json(raw)
        if not result:
            return jsonify({"error": "Réponse inattendue du modèle.", "raw": raw[:300]}), 500

        # On attache la description visuelle brute pour traçabilité (optionnel)
        result["_description_visuelle"] = description
        return jsonify(result)

    except requests.exceptions.ConnectionError:
        logger.error("Ollama non disponible sur %s",
                     current_app.config.get("OLLAMA_URL", "http://localhost:11434"))
        return jsonify({"error": "Ollama n'est pas disponible. Vérifiez qu'il est lancé (ollama serve)."}), 503
    except requests.exceptions.HTTPError as e:
        logger.error("Ollama HTTP error: %s", e)
        return jsonify({"error": f"Erreur Ollama: {e}"}), 500
    except Exception as e:
        logger.exception("Unexpected error in analyse_image")
        return jsonify({"error": str(e)}), 500


# ─── 2. Tendances marché tunisien (llama3.2 via Ollama) ───────────────────────

@ai_bp.route("/tendances", methods=["GET"])
def tendances():
    """
    Utilise llama3.2 local (Ollama) pour analyser les tendances du marché
    artisanal tunisien et les comparer avec les données du DW.
    """
    from datetime import date
    today = date.today().strftime("%d/%m/%Y")

    dw_context = _get_dw_context()
    text_model  = current_app.config.get("OLLAMA_MODEL", "llama3.2")

    prompt = f"""Tu es analyste marché e-commerce artisanal tunisien. Date: {today}.

Catalogue Sougui.TN (référence) :
{dw_context}

Génère UNIQUEMENT ce JSON (sans markdown, sans texte avant/après) :
{{"date_analyse":"{today}","tendances_globales":[{{"tendance":"T1","description":"desc1","opportunite":"opp1","score_opportunite":8}},{{"tendance":"T2","description":"desc2","opportunite":"opp2","score_opportunite":7}},{{"tendance":"T3","description":"desc3","opportunite":"opp3","score_opportunite":6}}],"categories_en_hausse":["cat1","cat2","cat3"],"categories_en_baisse":["cat1","cat2"],"evenements_a_venir":[{{"evenement":"ev1","date_approx":"mois","produits_recommandes":["p1","p2"]}},{{"evenement":"ev2","date_approx":"mois","produits_recommandes":["p1","p2"]}}],"analyse_vs_catalogue":"comparaison catalogue vs tendances","actions_immediates":["action1","action2","action3"]}}

Remplace chaque valeur placeholder (T1, T2, desc1, etc.) par du contenu réel sur le marché artisanal tunisien 2025-2026. Retourne UNIQUEMENT le JSON complété, rien d'autre."""

    try:
        raw = _call_ollama(
            messages=[{"role": "user", "content": prompt}],
            model=text_model,
            temperature=0.3,
            num_predict=1500
        )
        logger.debug("tendances raw: %s", raw[:300])
        result = _extract_json(raw)
        if not result:
            return jsonify({"error": "Réponse inattendue du modèle.", "raw": raw[:300]}), 500
        return jsonify(result)

    except requests.exceptions.ConnectionError:
        return jsonify({"error": "Ollama n'est pas disponible. Vérifiez qu'il est lancé (ollama serve)."}), 503
    except requests.exceptions.HTTPError as e:
        logger.error("Ollama HTTP error: %s", e)
        return jsonify({"error": f"Erreur Ollama: {e}"}), 500
    except Exception as e:
        logger.exception("Unexpected error in tendances")
        return jsonify({"error": str(e)}), 500


# ─── 3. Suggestions de nouveaux produits (llama3.2 via Ollama) ────────────────

@ai_bp.route("/suggestions", methods=["GET"])
def suggestions():
    """
    Utilise llama3.2 local (Ollama) pour analyser les gaps du catalogue
    et proposer 5 nouvelles idées de produits à fort potentiel.
    """
    dw_context = _get_dw_context()
    text_model  = current_app.config.get("OLLAMA_MODEL", "llama3.2")

    # Récupère les catégories existantes + CA par catégorie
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

    prompt = f"""Tu es consultant produit pour Sougui.TN (artisanat tunisien en ligne).
Prix autorisés : bijoux 15-60 TND, céramique 25-120 TND, textiles 20-90 TND, sacs 40-150 TND, déco 30-120 TND, mobilier 100-350 TND.
Catalogue : {dw_context}
CA par catégorie : {gaps_str}

RÈGLES STRICTES :
- nom_produit : 4 mots max
- description : 10 mots max
- pourquoi : 12 mots max
- public_cible : 5 mots max
- resume_strategique : 20 mots max
- gap_identifie : 8 mots max
- categorie_prioritaire : 3 mots max

Génère UNIQUEMENT ce JSON (sans markdown) :
{{"suggestions":[{{"rang":1,"nom_produit":"N1","categorie":"C1","description":"D1","pourquoi":"P1","prix_cible":50,"score_potentiel":80,"effort_lancement":"faible","public_cible":"PC1","saisonnalite":"toute l'année"}},{{"rang":2,"nom_produit":"N2","categorie":"C2","description":"D2","pourquoi":"P2","prix_cible":40,"score_potentiel":75,"effort_lancement":"moyen","public_cible":"PC2","saisonnalite":"fêtes"}},{{"rang":3,"nom_produit":"N3","categorie":"C3","description":"D3","pourquoi":"P3","prix_cible":35,"score_potentiel":70,"effort_lancement":"faible","public_cible":"PC3","saisonnalite":"toute l'année"}},{{"rang":4,"nom_produit":"N4","categorie":"C4","description":"D4","pourquoi":"P4","prix_cible":60,"score_potentiel":65,"effort_lancement":"moyen","public_cible":"PC4","saisonnalite":"été"}},{{"rang":5,"nom_produit":"N5","categorie":"C5","description":"D5","pourquoi":"P5","prix_cible":45,"score_potentiel":60,"effort_lancement":"élevé","public_cible":"PC5","saisonnalite":"hiver"}}],"resume_strategique":"RS","categorie_prioritaire":"CP","gap_identifie":"GI"}}

Remplace N1-N5, C1-C5, D1-D5, P1-P5, PC1-PC5, RS, CP, GI par du contenu réel COURT respectant les règles ci-dessus. Retourne UNIQUEMENT le JSON, rien d'autre."""

    try:
        raw = _call_ollama(
            messages=[{"role": "user", "content": prompt}],
            model=text_model,
            temperature=0.3,
            num_predict=3000
        )
        logger.debug("suggestions raw: %s", raw[:300])
        result = _extract_json(raw)
        if not result:
            return jsonify({"error": "Réponse inattendue du modèle.", "raw": raw[:300]}), 500
        return jsonify(result)

    except requests.exceptions.ConnectionError:
        return jsonify({"error": "Ollama n'est pas disponible. Vérifiez qu'il est lancé (ollama serve)."}), 503
    except requests.exceptions.HTTPError as e:
        logger.error("Ollama HTTP error: %s", e)
        return jsonify({"error": f"Erreur Ollama: {e}"}), 500
    except Exception as e:
        logger.exception("Unexpected error in suggestions")
        return jsonify({"error": str(e)}), 500