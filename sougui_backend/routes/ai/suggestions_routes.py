"""
routes/ai/suggestions_routes.py
--------------------------------
GET /api/ai/suggestions
Utilise llama3.2 local (Ollama) pour analyser les gaps du catalogue
et proposer 5 nouvelles idées de produits à fort potentiel.
"""

import logging
import requests
from flask import jsonify, current_app

from . import ai_bp
from .helpers import _call_ollama, _extract_json, _get_dw_context
from config.database import query_df

logger = logging.getLogger(__name__)


@ai_bp.route("/suggestions", methods=["GET"])
def suggestions():
    dw_context = _get_dw_context()
    text_model = current_app.config.get("OLLAMA_MODEL", "llama3.2")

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
            num_predict=3000,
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

