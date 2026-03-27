"""
routes/ai/tendances_routes.py
------------------------------
GET /api/ai/tendances
Utilise llama3.2 local (Ollama) pour analyser les tendances du marché
artisanal tunisien et les comparer avec les données du DW.
"""

import logging
import requests
from datetime import date
from flask import jsonify, current_app

from . import ai_bp
from .helpers import _call_ollama, _extract_json, _get_dw_context

logger = logging.getLogger(__name__)


@ai_bp.route("/tendances", methods=["GET"])
def tendances():
    today      = date.today().strftime("%d/%m/%Y")
    dw_context = _get_dw_context()
    text_model = current_app.config.get("OLLAMA_MODEL", "llama3.2")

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
            num_predict=1500,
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

