from flask import Blueprint, jsonify, request
from config.database import query_df, query_scalar

commandes_bp = Blueprint("commandes", __name__)


@commandes_bp.route("/volume", methods=["GET"])
def volume():
    """
    GET /api/commandes/volume?year=2025
    Number of orders per month.
    """
    year = request.args.get("year", type=int)
    year_filter = "AND YEAR(date_commande) = :year" if year else ""

    df = query_df(f"""
        SELECT
            MONTH(date_commande)     AS mois,
            MONTHNAME(date_commande) AS mois_nom,
            COUNT(*)                 AS nb_commandes
        FROM FACT_COMMANDES
        WHERE 1=1 {year_filter}
        GROUP BY mois, mois_nom
        ORDER BY mois
    """, {"year": year} if year else {})

    return jsonify(df.to_dict(orient="records"))


@commandes_bp.route("/delais", methods=["GET"])
def delais():
    """
    GET /api/commandes/delais
    Average processing and delivery delays — key logistics KPIs.
    """
    avg_traitement = query_scalar("""
        SELECT AVG(DATEDIFF(date_traitement, date_commande))
        FROM FACT_COMMANDES
        WHERE date_traitement IS NOT NULL
    """)

    avg_livraison = query_scalar("""
        SELECT AVG(DATEDIFF(date_livraison, date_expedition))
        FROM FACT_LIVRAISONS
        WHERE date_livraison IS NOT NULL
    """)

    return jsonify({
        "delai_moyen_traitement_jours": round(avg_traitement or 0, 1),
        "delai_moyen_livraison_jours":  round(avg_livraison  or 0, 1)
    })


@commandes_bp.route("/reclamations", methods=["GET"])
def reclamations():
    """
    GET /api/commandes/reclamations
    Total complaints and returned quantities — triggers anomaly alerts.
    """
    df = query_df("""
        SELECT
            MONTH(date_reclamation)     AS mois,
            MONTHNAME(date_reclamation) AS mois_nom,
            COUNT(*)                    AS nb_reclamations,
            SUM(quantite_retournee)     AS qte_retournee
        FROM FACT_RECLAMATIONS
        GROUP BY mois, mois_nom
        ORDER BY mois
    """)
    return jsonify(df.to_dict(orient="records"))
