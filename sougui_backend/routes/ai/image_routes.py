"""
routes/ai/image_routes.py
--------------------------
POST /api/ai/analyse-image
Analyse d'image produit en 2 étapes :
  Étape 1 — LLaVA : description visuelle précise de l'image
  Étape 2 — llama3.2 : analyse commerciale JSON à partir de la description
Body: multipart/form-data avec champ 'image' (jpg/png) + champ optionnel 'nom_produit'
"""

import base64
import logging
import requests
from flask import jsonify, request, current_app

from . import ai_bp
from .helpers import _call_ollama, _extract_json, _resize_image, _get_dw_context

logger = logging.getLogger(__name__)


@ai_bp.route("/analyse-image", methods=["POST"])
def analyse_image():
    if "image" not in request.files:
        return jsonify({"error": "Champ 'image' manquant dans la requête."}), 400

    file = request.files["image"]
    if not file.filename:
        return jsonify({"error": "Fichier image vide."}), 400

    # ── Champ optionnel : nom / description du produit saisi par l'utilisateur ─
    nom_produit = (request.form.get("nom_produit") or "").strip()

    # ── Préparation de l'image ────────────────────────────────────────────────
    img_bytes = file.read()
    img_bytes = _resize_image(img_bytes, max_size=800)
    img_b64   = base64.standard_b64encode(img_bytes).decode("utf-8")

    vision_model = current_app.config.get("OLLAMA_VISION_MODEL", "llava")
    text_model   = current_app.config.get("OLLAMA_MODEL", "llama3.2")
    dw_context   = _get_dw_context()

    try:
        # ── Étape 1 : LLaVA décrit l'image ───────────────────────────────────
        produit_hint = (
            f"The user indicates this product is: \"{nom_produit}\". "
            "Keep that in mind while describing the image. "
            if nom_produit else ""
        )
        step1_prompt = (
            f"{produit_hint}"
            "Look at this image carefully and describe exactly what you see. "
            "Identify: the type of object/product, its shape, material (ceramic, metal, wood, fabric, etc.), "
            "colors, decorative patterns, size estimate, and any text visible. "
            "Be precise and factual. Answer in French."
        )
        description = _call_ollama(
            messages=[{"role": "user", "content": step1_prompt, "images": [img_b64]}],
            model=vision_model,
            temperature=0.1,
        )
        logger.info("LLaVA description: %s", description[:300])

        # ── Étape 2 : llama3.2 génère l'analyse commerciale JSON ─────────────
        nom_produit_line = (
            f"Nom / type du produit indiqué par le vendeur : \"{nom_produit}\"\n"
            if nom_produit else ""
        )
        step2_prompt = f"""Tu es un expert en e-commerce artisanal tunisien pour Sougui.TN.

{nom_produit_line}Description visuelle du produit (fournie par un modèle de vision) :
\"\"\"{description}\"\"\"

RÈGLES OBLIGATOIRES pour le prix :
- Utilise le prix_moyen de notre catalogue DW (ci-dessous) comme référence principale.
- Fourchettes STRICTES par type ET taille de produit (marché artisanal tunisien) :

  CÉRAMIQUE / POTERIE :
    Petite pièce utilitaire (tasse, tasse+sous-tasse, bol, mug, petit verre) : 8 – 28 TND
    Pièce moyenne utilitaire (assiette, saladier, théière, plat)             : 25 – 65 TND
    Grande pièce / service complet / vase décoratif                         : 60 – 150 TND

  BIJOUX / ACCESSOIRES :
    Bague, boucles d'oreilles simples, bracelet fin                         : 8 – 35 TND
    Collier, parure, bracelet travaillé                                     : 30 – 80 TND

  TEXTILES :
    Fouta, serviette, petit coussin                                         : 18 – 55 TND
    Plaid, jeté de canapé, grand coussin décoratif                         : 45 – 110 TND

  SACS / MAROQUINERIE :
    Pochette, petit sac                                                     : 30 – 70 TND
    Sac moyen ou grand, cartable artisanal                                  : 65 – 160 TND

  DÉCORATION :
    Bougie, photophore, petit objet déco                                    : 12 – 40 TND
    Tableau, miroir, grande pièce déco                                      : 40 – 130 TND

  MOBILIER / GRANDES PIÈCES : 120 – 400 TND

- IMPORTANT : identifie d'abord la taille réelle du produit puis applique la sous-fourchette correspondante.
- Ne JAMAIS dépasser le plafond de la sous-fourchette sauf si le produit est manifestement premium (justifie-le).
- estimation_mensuelle : entre 5 et 80 ventes/mois (rester réaliste).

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
    "prix_min": <borne basse TND de la sous-fourchette correspondant à la taille du produit>,
    "prix_max": <borne haute TND de la sous-fourchette correspondant à la taille du produit>,
    "justification": "mentionne explicitement la taille du produit, la sous-fourchette choisie et pourquoi cet intervalle"
  }},
  "recommandations": ["conseil1", "conseil2", "conseil3"],
  "tendance_marche": "analyse de l'adéquation avec le marché tunisien actuel"
}}

Contexte de notre catalogue (prix_moyen à utiliser comme référence) :
{dw_context}"""

        raw = _call_ollama(
            messages=[{"role": "user", "content": step2_prompt}],
            model=text_model,
            temperature=0.1,
        )
        logger.debug("llama3.2 raw: %s", raw[:300])

        result = _extract_json(raw)
        if not result:
            return jsonify({"error": "Réponse inattendue du modèle.", "raw": raw[:300]}), 500

        result["_description_visuelle"] = description
        return jsonify(result)

    except requests.exceptions.ConnectionError:
        logger.error("Ollama non disponible sur %s",
                     current_app.config.get("OLLAMA_URL", "http://localhost:11434"))
        return jsonify({"error": "Ollama n'est pas disponible. Vérifiez qu'il est lancé (ollama serve)."}), 503
    except requests.exceptions.HTTPError as e:
        body = ""
        try:
            body = e.response.text[:300]
        except Exception:
            pass
        logger.error("Ollama HTTP error: %s — body: %s", e, body)
        return jsonify({"error": f"Erreur Ollama ({e.response.status_code}): {body or str(e)}"}), 500
    except Exception as e:
        logger.exception("Unexpected error in analyse_image")
        return jsonify({"error": str(e)}), 500

