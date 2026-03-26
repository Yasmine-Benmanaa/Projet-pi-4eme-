from flask import Blueprint, jsonify, request
from config.database import query_df

ventes_bp = Blueprint("ventes", __name__)


@ventes_bp.route("/top-produits", methods=["GET"])
def top_produits():
    """
    GET /api/ventes/top-produits?limit=10&categorie=Tout
    Top N products by revenue HT (matches the bar chart in Power BI).
    """
    limit      = request.args.get("limit", 10, type=int)
    categorie  = request.args.get("categorie", "Tout")

    cat_filter = "AND p.categorie = :categorie" if categorie != "Tout" else ""

    df = query_df(f"""
        SELECT
            p.nom_produit AS nom,
            SUM(v.Chiffre_d_affaire) AS revenue_ht,
            SUM(v.Quantite_vendue)   AS quantite,
            SUM(v.Marge)             AS marge
        FROM FACT_VENTES v
        JOIN DIM_PRODUIT p ON v.produit_id = p.produit_id
        WHERE 1=1 {cat_filter}
        GROUP BY p.nom_produit
        ORDER BY revenue_ht DESC
        LIMIT :limit
    """, {"limit": limit, "categorie": categorie} if categorie != "Tout" else {"limit": limit})

    return jsonify(df.to_dict(orient="records"))


@ventes_bp.route("/categories", methods=["GET"])
def categories():
    """GET /api/ventes/categories — distinct product categories for filter dropdowns."""
    df = query_df("SELECT DISTINCT categorie FROM DIM_PRODUIT ORDER BY categorie")
    cats = ["Tout"] + df["categorie"].tolist()
    return jsonify(cats)


@ventes_bp.route("/evolution", methods=["GET"])
def evolution():
    """
    GET /api/ventes/evolution?produit_id=42&annees=2
    Monthly revenue trend for a specific product over the last N years.
    """
    produit_id = request.args.get("produit_id", type=int)
    annees     = request.args.get("annees", 2, type=int)

    df = query_df("""
        SELECT
            YEAR(date_commande)      AS annee,
            MONTH(date_commande)     AS mois,
            SUM(Chiffre_d_affaire)   AS revenue_ht
        FROM FACT_VENTES
        WHERE produit_id = :produit_id
          AND date_commande >= DATE_SUB(CURDATE(), INTERVAL :annees YEAR)
        GROUP BY annee, mois
        ORDER BY annee, mois
    """, {"produit_id": produit_id, "annees": annees})

    return jsonify(df.to_dict(orient="records"))
