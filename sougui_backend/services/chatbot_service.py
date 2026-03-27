import requests
import json
import re
import logging
from flask import current_app
from config.database import query_df

logger = logging.getLogger(__name__)

DW_SCHEMA = """
You have access to a Data Warehouse for Sougui.TN (e-commerce, Tunisia).
Use ONLY these exact table and column names (PostgreSQL syntax, all lowercase):

fact_ventes (pk_vente, fk_date, fk_client, fk_produit, montant_ht,
             montant_tva, montant_ttc, fk_type_vente)
fact_livraison (pk_livraison, fk_date, fk_client, fk_ville,
                fk_methode_livraison, fk_mode_paiement, quantity, total, fk_produit)
fact_reclamation (reclamation_pk, fk_client, fk_date, fk_produit,
                  fk_motif, quantite, prix)
fact_achat (pk_achat, fk_fournisseur, fk_date, fk_mode,
            montantht, tva, montanttva, montanttttc)

dim_produit (id_produit, ugs, type, nom, categorie, en_stock, prix, url, owner, rating, interne_externe)
dim_client (pk_client, codeclient, nom, matricule_fiscale, codeville, type)
dim_fournisseur (pk_fournisseur, fournisseur, categorie, visitors, etat, url)
dim_localisation (id, pays, region, ville, codepostal)
dim_temp (pk_date, date, day, week, month, trimestre, semestre, yearr, monthname, dayname)
dim_type_vente (pk_type_vente, type_vente)
dim_methode_livraison (pk_methode_livraison, methode_livraison)
dim_mode_paiement (pk_modepaiement, modepaiement)
dim_motif (pf_motif, motif)

KPI definitions:
  Total Revenue HT  = SUM(fact_ventes.montant_ht)
  Total Revenue TTC = SUM(fact_ventes.montant_ttc)
  Nb Orders         = COUNT(fact_ventes.pk_vente)

Joins:
  fact_ventes JOIN dim_temp ON fk_date = pk_date
  fact_ventes JOIN dim_produit ON fk_produit = id_produit
  fact_ventes JOIN dim_client ON fk_client = pk_client
  fact_ventes JOIN dim_type_vente ON fk_type_vente = pk_type_vente
  fact_livraison JOIN dim_localisation ON fk_ville = id
  fact_reclamation JOIN dim_motif ON fk_motif = pf_motif

Use PostgreSQL syntax only.
"""

# Few-shot examples teach the small llama3.2 model to output clean JSON every time
FEW_SHOTS = """
EXAMPLES — follow this exact format, no text outside the JSON:

Q: Quel est le CA total ?
A: {"sql": "SELECT ROUND(SUM(fact_ventes.montant_ttc)::numeric, 2) AS ca_total FROM fact_ventes", "interpretation": "Le chiffre d'affaires total TTC est de X TND.", "recommendation": "Comparez ce chiffre avec l objectif annuel pour evaluer la performance."}

Q: Quel est le chiffre d'affaire pour chaque année ?
A: {"sql": "SELECT dim_temp.yearr AS annee, ROUND(SUM(fact_ventes.montant_ttc)::numeric, 2) AS ca_annuel FROM fact_ventes JOIN dim_temp ON fact_ventes.fk_date = dim_temp.pk_date GROUP BY dim_temp.yearr ORDER BY dim_temp.yearr", "interpretation": "Voici le chiffre d affaires TTC par annee.", "recommendation": "Comparez la progression annuelle pour identifier les tendances de croissance."}

Q: Quels produits dois-je promouvoir ?
A: {"sql": "SELECT dim_produit.id_produit, dim_produit.nom, COUNT(fact_ventes.pk_vente) AS nb_ventes, ROUND(AVG(fact_ventes.montant_ttc)::numeric, 2) AS revenu_moyen FROM fact_ventes JOIN dim_produit ON fact_ventes.fk_produit = dim_produit.id_produit GROUP BY dim_produit.id_produit, dim_produit.nom ORDER BY nb_ventes DESC LIMIT 5", "interpretation": "Voici les 5 produits les plus vendus, ideaux a promouvoir en priorite.", "recommendation": "Concentrez vos campagnes sur ces 5 produits pour maximiser le retour sur investissement."}

Q: Combien de commandes par mois ?
A: {"sql": "SELECT dim_temp.monthname AS mois, dim_temp.month AS num_mois, COUNT(fact_ventes.pk_vente) AS nb_commandes FROM fact_ventes JOIN dim_temp ON fact_ventes.fk_date = dim_temp.pk_date GROUP BY dim_temp.monthname, dim_temp.month ORDER BY dim_temp.month", "interpretation": "Voici le nombre de commandes par mois.", "recommendation": "Identifiez les mois creux pour planifier des promotions ciblees."}
"""

SYSTEM_PROMPT = f"""You are a BI assistant for Sougui.TN. You MUST respond with ONLY a raw JSON object — no markdown, no code fences, no explanation outside the JSON.

{DW_SCHEMA}

SQL RULES:
- Always use full table names — never undefined aliases
- CRITICAL: Every column used in GROUP BY MUST also appear in the SELECT clause
- When grouping by dim_temp.yearr, always SELECT dim_temp.yearr AS annee
- When grouping by dim_temp.monthname, always SELECT dim_temp.monthname AS mois AND dim_temp.month AS num_mois
- When grouping by dim_produit.nom, always SELECT dim_produit.nom
- For promotion / top products questions: add LIMIT 5
- For any list query: add LIMIT 10 unless user specifies otherwise
- Use ROUND(...::numeric, 2) for monetary values
- Always ORDER BY the grouping column(s) for time-series queries

{FEW_SHOTS}

Your response must be ONLY this (nothing before, nothing after):
{{"sql": "...", "interpretation": "...", "recommendation": "..."}}"""


def _extract_json(raw: str) -> dict:
    """Robustly extract JSON from LLM output, handling fences, prose, bad newlines."""
    # Strip markdown code fences
    cleaned = re.sub(r"```json\s*|```\s*", "", raw).strip()

    # 1. Direct parse (happy path)
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        pass

    # 2. Find first { ... } block
    match = re.search(r"\{[\s\S]*\}", cleaned)
    if match:
        candidate = match.group()
        try:
            return json.loads(candidate)
        except json.JSONDecodeError:
            # 3. Fix unescaped newlines inside string values
            fixed = re.sub(r'(?<!\\)\n', ' ', candidate)
            try:
                return json.loads(fixed)
            except json.JSONDecodeError:
                pass

    logger.warning("LLM JSON parse failed. Raw output:\n%s", raw)
    return {}


class ChatbotService:
    def __init__(self):
        self._history = []

    def answer(self, question: str) -> dict:
        ollama_url   = current_app.config.get("OLLAMA_URL",   "http://localhost:11434")
        ollama_model = current_app.config.get("OLLAMA_MODEL", "llama3.2")

        payload = {
            "model": ollama_model,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user",   "content": question}
            ],
            "stream": False,
            "options": {"temperature": 0.0}   # 0 = fully deterministic, best for JSON output
        }

        # ── Step 1: Call Ollama ──────────────────────────────────────────────
        try:
            resp = requests.post(
                f"{ollama_url}/api/chat",
                json=payload,
                timeout=120
            )
            resp.raise_for_status()
            raw = resp.json()["message"]["content"].strip()
            logger.debug("LLM raw: %s", raw)

        except requests.exceptions.ConnectionError:
            return self._error_response(question, "Ollama n'est pas démarré. Lancez 'ollama serve'.")
        except Exception as exc:
            return self._error_response(question, f"Erreur Ollama : {exc}")

        # ── Step 2: Parse JSON ───────────────────────────────────────────────
        llm_result = _extract_json(raw)

        if not llm_result:
            # Surface the raw LLM reply so the user knows what went wrong
            return self._error_response(
                question,
                f"Le modèle n'a pas retourné de JSON valide. Réponse reçue : {raw[:400]}"
            )

        sql            = llm_result.get("sql", "").strip()
        interpretation = llm_result.get("interpretation", "")
        recommendation = llm_result.get("recommendation", "")

        # ── Step 3: Execute SQL ──────────────────────────────────────────────
        data, error = [], None

        if sql:
            try:
                sql  = self._fix_aliases(sql)
                df   = query_df(sql)
                data = df.to_dict(orient="records")
            except Exception as exc:
                error = str(exc)
                logger.error("SQL error [%s]: %s", sql, exc)
        else:
            error = "Aucune requête SQL générée par le modèle."

        result = {
            "question":       question,
            "sql":            sql,
            "data":           data,
            "interpretation": interpretation or "Voici les résultats.",
            "recommendation": recommendation,
            "error":          error
        }

        self._history.append({"question": question, "answer": interpretation})
        if len(self._history) > 20:
            self._history.pop(0)

        return result

    def _fix_aliases(self, sql: str) -> str:
        """Replace undefined short aliases with full table names."""
        alias_map = {
            "dim_produit":           ["p", "dp"],
            "dim_client":            ["c", "dc"],
            "dim_fournisseur":       ["f", "df"],
            "dim_localisation":      ["l", "dl"],
            "dim_temp":              ["t", "dt"],
            "dim_type_vente":        ["tv"],
            "dim_methode_livraison": ["ml"],
            "dim_mode_paiement":     ["mp"],
            "dim_motif":             ["mo"],
            "fact_ventes":           ["fv"],
            "fact_livraison":        ["fl"],
            "fact_reclamation":      ["fr"],
            "fact_achat":            ["fa"],
        }
        for table, aliases in alias_map.items():
            for alias in aliases:
                defined = re.search(
                    rf"(?:FROM|JOIN)\s+{re.escape(table)}\s+(?:AS\s+)?{re.escape(alias)}\b",
                    sql, re.IGNORECASE
                )
                if not defined:
                    sql = re.sub(rf"\b{re.escape(alias)}\.", f"{table}.", sql)
        return sql

    def _error_response(self, question: str, message: str) -> dict:
        return {
            "question":       question,
            "sql":            "",
            "data":           [],
            "interpretation": "",
            "recommendation": "",
            "error":          message
        }

    def get_history(self):
        return self._history