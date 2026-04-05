from flask import Blueprint, jsonify, request
from config.database import query_df, query_scalar

kpi_bp = Blueprint("kpis", __name__)

@kpi_bp.route("/summary", methods=["GET"])
def summary():
    try:
        ca_ht          = query_scalar("SELECT COALESCE(SUM(montant_ht), 0) FROM fact_ventes")
        ca_ttc         = query_scalar("SELECT COALESCE(SUM(montant_ttc), 0) FROM fact_ventes")
        nb_orders      = query_scalar("SELECT COUNT(*) FROM fact_ventes")
        qte_vendue     = query_scalar("SELECT COALESCE(SUM(quantity), 0) FROM fact_livraison")
        nb_reclamations= query_scalar("SELECT COUNT(*) FROM fact_reclamation")

        return jsonify({
            "total_revenue_ht":  round(float(ca_ht), 2),
            "total_revenue_ttc": round(float(ca_ttc), 2),
            "nb_orders":         int(nb_orders),
            "qte_vendue":        int(qte_vendue),
            "nb_reclamations":   int(nb_reclamations),
            "kpi_status": {
                "ca": "vert"
            }
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@kpi_bp.route("/recommendations", methods=["GET"])
def recommendations():
    """
    Retourne 3 listes de recommandations basées sur les données réelles :
    - produits à promouvoir (stock élevé, ventes faibles)
    - produits jamais vendus
    - produits en rupture mais très demandés
    """
    try:
        # 1. Produits à promouvoir : en stock mais peu vendus
        df_promo = query_df("""
            SELECT
                p.nom,
                p.categorie,
                p.prix,
                p.en_stock,
                COALESCE(v.nb_ventes, 0) AS nb_ventes,
                COALESCE(v.ca, 0)        AS ca
            FROM dim_produit p
            LEFT JOIN (
                SELECT fk_produit,
                       COUNT(*)          AS nb_ventes,
                       SUM(montant_ttc)  AS ca
                FROM fact_ventes
                GROUP BY fk_produit
            ) v ON p.id_produit = v.fk_produit
            WHERE p.en_stock = true
              AND COALESCE(v.nb_ventes, 0) < 5
            ORDER BY p.prix DESC
            LIMIT 8
        """)

        # 2. Produits jamais vendus
        df_jamais = query_df("""
            SELECT p.nom, p.categorie, p.prix
            FROM dim_produit p
            WHERE p.id_produit NOT IN (
                SELECT DISTINCT fk_produit FROM fact_ventes
            )
            AND p.en_stock = true
            ORDER BY p.prix DESC
            LIMIT 5
        """)

        # 3. Produits rupture de stock mais très demandés (réclamations)
        df_rupture = query_df("""
            SELECT
                p.nom,
                p.categorie,
                p.prix,
                COUNT(r.reclamation_pk) AS nb_reclamations
            FROM dim_produit p
            JOIN fact_reclamation r ON p.id_produit = r.fk_produit
            WHERE p.en_stock = false
            GROUP BY p.nom, p.categorie, p.prix
            ORDER BY nb_reclamations DESC
            LIMIT 5
        """)

        return jsonify({
            "a_promouvoir": df_promo.to_dict(orient="records"),
            "jamais_vendus": df_jamais.to_dict(orient="records"),
            "rupture_demandee": df_rupture.to_dict(orient="records")
        })

    except Exception as e:
        return jsonify({"error": str(e)}), 500
