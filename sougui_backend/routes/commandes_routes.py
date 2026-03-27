from flask import Blueprint, jsonify, request
from config.database import query_df, query_scalar

commandes_bp = Blueprint("commandes", __name__)


@commandes_bp.route("/volume", methods=["GET"])
def volume():
    """
    GET /api/commandes/volume?year=2025
    Number of sales (ventes) per month, joined via dim_temp.
    """
    year = request.args.get("year", type=int)
    year_filter = "AND t.yearr = :year" if year else ""

    df = query_df(f"""
        SELECT
            t.month       AS mois,
            t.monthname   AS mois_nom,
            COUNT(v.pk_vente) AS nb_commandes
        FROM fact_ventes v
        JOIN dim_temp t ON v.fk_date = t.pk_date
        WHERE 1=1 {year_filter}
        GROUP BY t.month, t.monthname
        ORDER BY t.month
    """, {"year": year} if year else {})

    return jsonify(df.to_dict(orient="records"))


@commandes_bp.route("/delais", methods=["GET"])
def delais():
    """
    GET /api/commandes/delais
    Livraison stats: count and total revenue per delivery method.
    """
    nb_livraisons = query_scalar("SELECT COUNT(*) FROM fact_livraison")
    total_revenue = query_scalar("SELECT COALESCE(SUM(total), 0) FROM fact_livraison")
    avg_qty       = query_scalar("SELECT COALESCE(AVG(quantity), 0) FROM fact_livraison")

    return jsonify({
        "nb_livraisons":              int(nb_livraisons or 0),
        "revenu_total_livraisons":    round(float(total_revenue or 0), 2),
        "quantite_moyenne_livraison": round(float(avg_qty or 0), 2),
    })


@commandes_bp.route("/reclamations", methods=["GET"])
def reclamations():
    """
    GET /api/commandes/reclamations
    Complaints count and returned quantities per month, from fact_reclamation.
    """
    df = query_df("""
        SELECT
            t.month     AS mois,
            t.monthname AS mois_nom,
            COUNT(r.reclamation_pk) AS nb_reclamations,
            SUM(r.quantite)         AS qte_retournee
        FROM fact_reclamation r
        JOIN dim_temp t ON r.fk_date = t.pk_date
        GROUP BY t.month, t.monthname
        ORDER BY t.month
    """)
    return jsonify(df.to_dict(orient="records"))
