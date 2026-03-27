"""
services/chatbot/prompt.py
--------------------------
Règles SQL et assemblage du system prompt final.
Importe DW_SCHEMA (schema.py) et FEW_SHOTS (few_shots.py).
"""

from .schema import DW_SCHEMA
from .few_shots import FEW_SHOTS

SQL_RULES = """
SQL RULES:

[STRUCTURE]
- Always use full table names — never undefined aliases
- CRITICAL: Every column used in GROUP BY MUST also appear in the SELECT clause
- CRITICAL: NEVER mix a global aggregate (SUM/COUNT over all rows) with GROUP BY at the same SELECT level — use a scalar subquery: SELECT (SELECT ROUND(SUM(montant_ttc)::numeric,2) FROM fact_ventes) AS ca_total, dim_produit.nom, COUNT(*) AS nb_ventes FROM fact_ventes JOIN dim_produit ON ... GROUP BY dim_produit.nom
- NEVER use window functions (OVER()) together with GROUP BY on the same query level

[GROUPING]
- When grouping by dim_temp.yearr → always SELECT dim_temp.yearr AS annee
- When grouping by dim_temp.monthname → always SELECT dim_temp.monthname AS mois, dim_temp.month AS num_mois
- When grouping by dim_temp.trimestre → always SELECT dim_temp.yearr AS annee, dim_temp.trimestre
- When grouping by dim_produit.nom → always SELECT dim_produit.nom, dim_produit.categorie
- When grouping by dim_client.nom → always SELECT dim_client.nom AS client

[FILTERING]
- Filter by year: WHERE dim_temp.yearr = YYYY (requires JOIN dim_temp)
- Filter by month: WHERE dim_temp.month = N (requires JOIN dim_temp)
- Filter by category: WHERE dim_produit.categorie = '...' (requires JOIN dim_produit)
- For out-of-stock: WHERE dim_produit.en_stock = false (no join needed)

[MISSING DATA PATTERNS]
- CRITICAL: To find products NEVER sold → start from dim_produit, LEFT JOIN fact_ventes ON id_produit = fk_produit, WHERE fact_ventes.fk_produit IS NULL. NEVER use NOT IN on the same table.
- To find clients with no orders → start from dim_client, LEFT JOIN fact_ventes ON pk_client = fk_client, WHERE fact_ventes.fk_client IS NULL

[FORMATTING]
- Use ROUND(...::numeric, 2) for all monetary values
- Use NULLIF(denominator, 0) to avoid division by zero
- For top-N ranking: add ORDER BY ... DESC LIMIT N
- For bottom-N ranking: add ORDER BY ... ASC LIMIT N
- For list queries: LIMIT 10 unless user specifies otherwise
- Always ORDER BY time column(s) for time-series (yearr, month, trimestre)
"""

SYSTEM_PROMPT = (
    "You are a BI assistant for Sougui.TN. "
    "You MUST respond with ONLY a raw JSON object — no markdown, no code fences, no explanation outside the JSON.\n\n"
    + DW_SCHEMA
    + SQL_RULES
    + FEW_SHOTS
    + '\nYour response must be ONLY this (nothing before, nothing after):\n'
    + '{"sql": "...", "interpretation": "...", "recommendation": "..."}'
)

