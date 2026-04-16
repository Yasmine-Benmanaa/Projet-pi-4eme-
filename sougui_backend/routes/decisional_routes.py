"""
routes/decisional_routes.py
"""

from flask import Blueprint, jsonify, request
from services.decisional_service import (
    get_bcg_matrix,
    get_sante_commerciale,
    get_forecast_reappro,
    simulate_whatif,
)

decisional_bp = Blueprint("decisional", __name__)


@decisional_bp.route("/bcg", methods=["GET"])
def bcg_matrix():
    try:
        return jsonify(get_bcg_matrix())
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@decisional_bp.route("/sante", methods=["GET"])
def sante_commerciale():
    try:
        return jsonify(get_sante_commerciale())
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@decisional_bp.route("/reappro", methods=["GET"])
def forecast_reappro():
    top_n = request.args.get("top", 25, type=int)
    if top_n < 1 or top_n > 100:
        return jsonify({"error": "top doit être entre 1 et 100"}), 400
    try:
        data = get_forecast_reappro(top_n=top_n)
        nb_urgent      = sum(1 for d in data if d.get("urgence", "").startswith("🔴"))
        nb_prioritaire = sum(1 for d in data if d.get("urgence", "").startswith("🟠"))
        return jsonify({
            "nb_produits":    len(data),
            "nb_urgent":      nb_urgent,
            "nb_prioritaire": nb_prioritaire,
            "montant_total":  round(sum(d.get("montant_commande", 0) for d in data), 2),
            "data":           data,
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@decisional_bp.route("/whatif", methods=["GET", "POST"])
def whatif_simulator():
    body = request.get_json(force=True, silent=True) or {}
    categorie          = body.get("categorie", "Toutes")
    variation_prix_pct = float(body.get("variation_prix_pct", 0))
    periods            = int(body.get("periods", 3))

    if variation_prix_pct < -50 or variation_prix_pct > 50:
        return jsonify({"error": "variation_prix_pct doit être entre -50 et +50"}), 400

    try:
        return jsonify(simulate_whatif(categorie, variation_prix_pct, periods))
    except Exception as e:
        return jsonify({"error": str(e)}), 500