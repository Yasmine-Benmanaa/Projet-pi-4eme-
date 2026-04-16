"""
routes/demand_prediction_routes.py
"""

from flask import Blueprint, jsonify, request
from services.demand_prediction_service import get_products, predict_demand

demand_bp = Blueprint("demand", __name__)


@demand_bp.route("/products", methods=["GET"])
def products():
    try:
        return jsonify(get_products())
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@demand_bp.route("/predict", methods=["GET"])
def predict():
    pid = request.args.get("pid", type=int)
    if pid is None:
        return jsonify({"error": "Paramètre 'pid' requis (id_produit)."}), 400

    periods = request.args.get("periods", 6, type=int)
    if not (1 <= periods <= 12):
        return jsonify({"error": "periods doit être entre 1 et 12."}), 400

    try:
        return jsonify(predict_demand(pid, periods))
    except ValueError as e:
        return jsonify({"error": str(e)}), 404
    except Exception as e:
        return jsonify({"error": str(e)}), 500