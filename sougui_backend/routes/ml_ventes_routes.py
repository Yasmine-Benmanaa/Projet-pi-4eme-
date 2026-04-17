"""
routes/ml_ventes_routes.py
"""

from flask import Blueprint, jsonify
import os
from services.ml_ventes_service import (
    get_calendrier_promo,
    _CALENDRIER,
    _find_calendrier_csv,
    _HERE as _SVC_HERE,
)

ml_ventes_bp = Blueprint("ml_ventes", __name__)


@ml_ventes_bp.route("/promo/calendrier", methods=["GET"])
def calendrier_promo():
    try:
        data = get_calendrier_promo()
        return jsonify(data)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@ml_ventes_bp.route("/promo/debug", methods=["GET"])
def calendrier_debug():
    """Diagnostic : affiche les chemins testés pour trouver le CSV."""
    candidates = [
        os.path.normpath(os.path.join(_SVC_HERE, "..", "..", "notebook ml", "ventes", "calendrier_promotionnel.csv")),
        os.path.normpath(os.path.join(_SVC_HERE, "..", "notebook ml", "ventes", "calendrier_promotionnel.csv")),
        os.path.normpath(os.path.join(_SVC_HERE, "..", "..", "..", "notebook ml", "ventes", "calendrier_promotionnel.csv")),
        os.path.normpath(os.path.join(_SVC_HERE, "calendrier_promotionnel.csv")),
        os.path.normpath(os.path.join(_SVC_HERE, "..", "calendrier_promotionnel.csv")),
    ]
    return jsonify({
        "services_dir": _SVC_HERE,
        "csv_found": _CALENDRIER,
        "chemins_testes": [
            {"path": p, "exists": os.path.isfile(p)}
            for p in candidates
        ],
    })