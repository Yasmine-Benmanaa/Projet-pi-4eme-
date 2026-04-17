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
    import traceback

    def safe_query(sql, fallback=None):
        """Execute a query and return empty list on any error."""
        try:
            df = query_df(sql)
            return df.to_dict(orient="records")
        except Exception:
            return fallback if fallback is not None else []

    try:
        # 1. Produits à promouvoir : en stock mais peu vendus
        # Use CAST to handle boolean stored as int (0/1) or bool
        promo = safe_query("""
            SELECT
                p.nom,
                p.categorie,
                p.prix,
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
            WHERE CAST(p.en_stock AS INTEGER) = 1
              AND COALESCE(v.nb_ventes, 0) < 5
            ORDER BY p.prix DESC
            LIMIT 8
        """)

        # fallback without en_stock filter if empty
        if not promo:
            promo = safe_query("""
                SELECT
                    p.nom,
                    p.categorie,
                    p.prix,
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
                WHERE COALESCE(v.nb_ventes, 0) < 5
                ORDER BY p.prix DESC
                LIMIT 8
            """)

        # 2. Produits jamais vendus
        jamais = safe_query("""
            SELECT p.nom, p.categorie, p.prix
            FROM dim_produit p
            WHERE p.id_produit NOT IN (
                SELECT DISTINCT fk_produit FROM fact_ventes WHERE fk_produit IS NOT NULL
            )
            ORDER BY p.prix DESC
            LIMIT 5
        """)

        # 3. Produits rupture de stock mais très demandés
        # Try with fk_produit first, then fallback to join on nom/categorie
        rupture = safe_query("""
            SELECT
                p.nom,
                p.categorie,
                p.prix,
                COUNT(*) AS nb_reclamations
            FROM dim_produit p
            JOIN fact_reclamation r ON p.id_produit = r.fk_produit
            WHERE CAST(p.en_stock AS INTEGER) = 0
            GROUP BY p.nom, p.categorie, p.prix
            ORDER BY nb_reclamations DESC
            LIMIT 5
        """)

        # fallback: just show out-of-stock products if reclamation join fails
        if not rupture:
            rupture = safe_query("""
                SELECT p.nom, p.categorie, p.prix, 0 AS nb_reclamations
                FROM dim_produit p
                WHERE CAST(p.en_stock AS INTEGER) = 0
                ORDER BY p.prix DESC
                LIMIT 5
            """)

        return jsonify({
            "a_promouvoir":    promo,
            "jamais_vendus":   jamais,
            "rupture_demandee": rupture
        })

    except Exception as e:
        return jsonify({"error": str(e), "trace": traceback.format_exc()}), 500
