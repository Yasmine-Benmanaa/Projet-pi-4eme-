"""
routes/ml_ventes_routes.py
"""

from flask import Blueprint, jsonify
from services.ml_ventes_service import (
    get_calendrier_promo,
)

ml_ventes_bp = Blueprint("ml_ventes", __name__)


@ml_ventes_bp.route("/promo/calendrier", methods=["GET"])
def calendrier_promo():
    try:
        data = get_calendrier_promo()
        return jsonify(data)
    except Exception as e:
        return jsonify({"error": str(e)}), 500