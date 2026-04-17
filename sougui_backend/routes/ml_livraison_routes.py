from flask import Blueprint, jsonify, request
from services.ml_livraison_service import (
    get_livraison_objectifs,
    # Logistiques
    objectif_segmentation_commandes,
    objectif_prevision_commandes,
    objectif_prediction_montant,
    objectif_score_risque_livraison,
    objectif_smart_packaging,
    objectif_analyse_geospatiale,
    # Financiers
    objectif_anomalies_financieres,
    objectif_flux_financiers,
    objectif_gestion_logistique_financiere,
)

ml_livraison_bp = Blueprint("ml_livraison", __name__)


# ── Point d'entrée principal (tous les objectifs) ─────────────────────────────

@ml_livraison_bp.route("/livraison/objectifs", methods=["GET"])
def livraison_objectifs():
    """GET /api/ml/livraison/objectifs — Retourne les 9 objectifs ML livraison."""
    try:
        return jsonify(get_livraison_objectifs())
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ── Routes logistiques individuelles ─────────────────────────────────────────

@ml_livraison_bp.route("/livraison/segmentation", methods=["GET"])
def livraison_segmentation():
    """GET /api/ml/livraison/segmentation — KMeans + DBSCAN sur les commandes."""
    try:
        return jsonify(objectif_segmentation_commandes())
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@ml_livraison_bp.route("/livraison/prevision-commandes", methods=["GET"])
def livraison_prevision():
    """GET /api/ml/livraison/prevision-commandes?periods=6 — XGBoost TS."""
    periods = request.args.get("periods", 6, type=int)
    try:
        return jsonify(objectif_prevision_commandes(periods=periods))
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@ml_livraison_bp.route("/livraison/prediction-montant", methods=["GET"])
def livraison_prediction_montant():
    """GET /api/ml/livraison/prediction-montant — Ridge vs Random Forest."""
    try:
        return jsonify(objectif_prediction_montant())
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@ml_livraison_bp.route("/livraison/score-risque", methods=["GET"])
def livraison_score_risque():
    """GET /api/ml/livraison/score-risque — Random Forest Classifier + Isolation Forest."""
    try:
        return jsonify(objectif_score_risque_livraison())
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@ml_livraison_bp.route("/livraison/packaging", methods=["GET"])
def livraison_packaging():
    """GET /api/ml/livraison/packaging — XGBoost multi-label packaging recommender."""
    try:
        return jsonify(objectif_smart_packaging())
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@ml_livraison_bp.route("/livraison/geospatial", methods=["GET"])
def livraison_geospatial():
    """GET /api/ml/livraison/geospatial — KMeans GPS + Haversine."""
    try:
        return jsonify(objectif_analyse_geospatiale())
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ── Routes financières (conservées) ──────────────────────────────────────────

@ml_livraison_bp.route("/livraison/anomalies", methods=["GET"])
def livraison_anomalies():
    """GET /api/ml/livraison/anomalies — Isolation Forest sur transactions."""
    try:
        return jsonify(objectif_anomalies_financieres())
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@ml_livraison_bp.route("/livraison/flux", methods=["GET"])
def livraison_flux():
    """GET /api/ml/livraison/flux — Flux financiers et régularité virements."""
    try:
        return jsonify(objectif_flux_financiers())
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@ml_livraison_bp.route("/livraison/logistique", methods=["GET"])
def livraison_logistique():
    """GET /api/ml/livraison/logistique — Ruptures, délais, virements fournisseurs."""
    try:
        return jsonify(objectif_gestion_logistique_financiere())
    except Exception as e:
        return jsonify({"error": str(e)}), 500
