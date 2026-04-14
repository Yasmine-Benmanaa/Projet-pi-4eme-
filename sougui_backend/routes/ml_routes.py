from flask import Blueprint, jsonify, request
from services.prediction_service import get_prediction, get_top_products_prediction

ml_bp = Blueprint("ml", __name__)


@ml_bp.route("/predict/ventes", methods=["GET"])
def predict_ventes():
    """
    GET /api/ml/predict/ventes?periods=6&method=auto
    Returns monthly CA forecast.
    method: auto | arima | moving_average | exp_smoothing
    """
    periods = request.args.get("periods", 6, type=int)
    method  = request.args.get("method", "auto")

    if periods < 1 or periods > 24:
        return jsonify({"error": "periods doit être entre 1 et 24"}), 400

    try:
        result = get_prediction(periods=periods, method=method)
        return jsonify(result)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@ml_bp.route("/predict/top-produits", methods=["GET"])
def predict_top_produits():
    """
    GET /api/ml/predict/top-produits?periods=3&top=5
    Returns forecast for top N products.
    """
    periods = request.args.get("periods", 3, type=int)
    top_n   = request.args.get("top", 5, type=int)

    try:
        result = get_top_products_prediction(periods=periods, top_n=top_n)
        return jsonify(result)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@ml_bp.route("/status", methods=["GET"])
def ml_status():
    """GET /api/ml/status — check which ML libraries are available."""
    libs = {}
    for lib in ["statsmodels", "sklearn", "numpy", "pandas"]:
        try:
            __import__(lib)
            libs[lib] = "✅ installed"
        except ImportError:
            libs[lib] = "❌ not installed"

    return jsonify({"libraries": libs})
