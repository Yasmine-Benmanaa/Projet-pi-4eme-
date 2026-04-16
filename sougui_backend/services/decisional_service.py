"""
services/decisional_service.py
================================
4 outils décisionnels orientés futur :

  1. get_bcg_matrix()          → Matrice BCG produits (Stars/Cash Cows/Dogs/Question Marks)
  2. get_sante_commerciale()   → Score de santé globale (0–100) avec 4 sous-indicateurs
  3. get_forecast_reappro()    → ARIMA par produit + plan de réapprovisionnement
  4. simulate_whatif()         → Simulateur "Et Si ?" — élasticité-prix
"""

import warnings
import numpy as np
import pandas as pd
from config.database import query_df

warnings.filterwarnings("ignore")


# ─────────────────────────────────────────────────────────────────────────────
# 1. MATRICE BCG
# ─────────────────────────────────────────────────────────────────────────────

def get_bcg_matrix() -> dict:
    """
    Classe chaque produit selon 2 axes :
      • Taux de croissance  = (CA 6 derniers mois) vs (CA 6 mois précédents)
      • Part de marché      = CA produit / CA total × 100

    Quadrants :
      ⭐ Stars         → croissance↑ + part↑   → INVESTIR
      🐄 Cash Cows    → croissance↓ + part↑   → MAINTENIR
      ❓ Question Marks→ croissance↑ + part↓  → DÉCIDER
      🐕 Dogs         → croissance↓ + part↓   → RETIRER / PROMO
    """
    df = query_df("""
        SELECT
            p.nom           AS produit,
            p.categorie,
            p.prix,
            SUM(v.montant_ht)                                                AS ca_total,
            SUM(CASE WHEN t.month >= EXTRACT(MONTH FROM CURRENT_DATE) - 5
                          AND t.yearr = EXTRACT(YEAR FROM CURRENT_DATE)
                     THEN v.montant_ht ELSE 0 END)                           AS ca_recent,
            SUM(CASE WHEN (t.month < EXTRACT(MONTH FROM CURRENT_DATE) - 5
                          AND t.yearr = EXTRACT(YEAR FROM CURRENT_DATE))
                          OR t.yearr = EXTRACT(YEAR FROM CURRENT_DATE) - 1
                     THEN v.montant_ht ELSE 0 END)                           AS ca_precedent
        FROM fact_ventes v
        JOIN dim_produit  p ON v.fk_produit = p.id_produit
        JOIN dim_temp     t ON v.fk_date    = t.pk_date
        GROUP BY p.nom, p.categorie, p.prix
        HAVING SUM(v.montant_ht) > 0
    """)

    if df.empty:
        return {"products": [], "stats": {}}

    ca_grand_total = df["ca_total"].sum()
    df["market_share"] = (df["ca_total"] / ca_grand_total * 100).round(2)

    df["ca_recent"]    = df["ca_recent"].fillna(0).astype(float)
    df["ca_precedent"] = df["ca_precedent"].fillna(0).astype(float)
    df["growth_rate"]  = df.apply(
        lambda r: round((r["ca_recent"] - r["ca_precedent"]) / r["ca_precedent"] * 100, 1)
        if r["ca_precedent"] > 0 else (50.0 if r["ca_recent"] > 0 else 0.0),
        axis=1
    )

    growth_median = df["growth_rate"].median()
    share_median  = df["market_share"].median()

    def _quadrant(row):
        g, s = row["growth_rate"], row["market_share"]
        if g >= growth_median and s >= share_median: return "stars"
        if g <  growth_median and s >= share_median: return "cash_cows"
        if g >= growth_median and s <  share_median: return "question_marks"
        return "dogs"

    def _action(q):
        return {
            "stars":          "⭐ Investir fortement — protéger la position",
            "cash_cows":      "🐄 Maintenir — générer du cash sans sur-investir",
            "question_marks": "❓ Décider vite — potentiel à confirmer",
            "dogs":           "🐕 Réduire — promo ou retrait du catalogue",
        }[q]

    df["quadrant"] = df.apply(_quadrant, axis=1)
    df["action"]   = df["quadrant"].apply(_action)
    df["ca_total"] = df["ca_total"].round(2)

    counts = df["quadrant"].value_counts().to_dict()
    return {
        "products": df[["produit","categorie","prix","ca_total",
                         "market_share","growth_rate","quadrant","action"]].to_dict(orient="records"),
        "stats": {
            "growth_median":  round(float(growth_median), 1),
            "share_median":   round(float(share_median), 2),
            "ca_grand_total": round(float(ca_grand_total), 2),
            "counts":         counts,
        }
    }


# ─────────────────────────────────────────────────────────────────────────────
# 2. SCORE DE SANTÉ COMMERCIALE
# ─────────────────────────────────────────────────────────────────────────────

def get_sante_commerciale(window: int = 3) -> dict:
    """
    Score composite 0–100 sur 3 sous-indicateurs.
    Fenêtre calendaire fixe : les `window` mois se terminant au mois courant
    vs les `window` mois qui les précèdent.
    Les mois sans données dans la fenêtre courante sont prédits par moyenne
    mobile des 6 derniers mois connus.
    """
    # ── 1. Générer les listes de (year, month) pour les deux fenêtres ─────────
    now = pd.Timestamp.now()

    def _prev_months(anchor_year, anchor_month, n):
        """Retourne n mois se terminant à anchor (inclus), du plus ancien au plus récent."""
        result = []
        y, m = anchor_year, anchor_month
        for _ in range(n):
            result.append((y, m))
            m -= 1
            if m == 0:
                m = 12; y -= 1
        return list(reversed(result))

    cur_months  = _prev_months(now.year, now.month, window)

    # La fenêtre précédente commence juste avant la fenêtre courante
    prev_anchor_y, prev_anchor_m = cur_months[0][0], cur_months[0][1]
    prev_anchor_m -= 1
    if prev_anchor_m == 0:
        prev_anchor_m = 12; prev_anchor_y -= 1
    prev_months = _prev_months(prev_anchor_y, prev_anchor_m, window)

    # ── 2. Historique mensuel complet (pour la prévision) ────────────────────
    hist = query_df("""
        SELECT t.yearr AS year, t.month AS month,
               COALESCE(SUM(v.montant_ht), 0)  AS ca,
               COUNT(v.pk_vente)               AS nb_ventes
        FROM fact_ventes v
        JOIN dim_temp t ON v.fk_date = t.pk_date
        GROUP BY t.yearr, t.month
        ORDER BY t.yearr, t.month
    """)

    # Dictionnaire (year, month) → (ca, nb_ventes)
    hist_dict: dict = {}
    if not hist.empty:
        for _, row in hist.iterrows():
            hist_dict[(int(row["year"]), int(row["month"]))] = (
                float(row["ca"]), int(row["nb_ventes"])
            )

    # Moyenne mobile sur les 6 derniers mois connus pour prédire les mois vides
    known_months = sorted(hist_dict.keys())

    def _predict_ca(y, m):
        """Moyenne mobile sur les 6 mois connus qui précèdent (y, m)."""
        before = [(yy, mm) for (yy, mm) in known_months
                  if (yy, mm) < (y, m)][-6:]
        if not before:
            return 0.0, 0
        ca_vals = [hist_dict[k][0] for k in before]
        nv_vals = [hist_dict[k][1] for k in before]
        return round(sum(ca_vals) / len(ca_vals), 2), round(sum(nv_vals) / len(nv_vals))

    # ── 3. Agréger les KPIs, en prédisant les mois sans données ──────────────
    mois_predits: list = []   # liste de (y, m) prédits dans la fenêtre courante

    def _kpis_for_months(month_list, allow_predict=False):
        ca_total, nv_total = 0.0, 0
        for (y, m) in month_list:
            if (y, m) in hist_dict and hist_dict[(y, m)][0] > 0:
                ca, nv = hist_dict[(y, m)]
            elif allow_predict:
                ca, nv = _predict_ca(y, m)
                if ca > 0:
                    mois_predits.append((y, m))
            else:
                ca, nv = 0.0, 0
            ca_total += ca
            nv_total += nv
        panier = ca_total / nv_total if nv_total > 0 else 0.0
        return ca_total, nv_total, panier

    ca_cur,  ventes_cur,  panier_cur  = _kpis_for_months(cur_months,  allow_predict=True)
    ca_prev, ventes_prev, panier_prev = _kpis_for_months(prev_months, allow_predict=False)

    # ── 3. Réclamations sur la période courante ───────────────────────────────
    nb_rec = 0
    for (y, m) in cur_months:
        r = query_df("""
            SELECT COUNT(*) AS n FROM fact_reclamation r
            JOIN dim_temp t ON r.fk_date = t.pk_date
            WHERE t.yearr = :y AND t.month = :m
        """, {"y": y, "m": m})
        nb_rec += int(r["n"].iloc[0]) if not r.empty else 0

    # ── 4. Indicateurs ────────────────────────────────────────────────────────
    def _pct(new, old):
        if old == 0: return 0.0
        return round((new - old) / old * 100, 1)

    ca_growth     = _pct(ca_cur,     ca_prev)
    panier_growth = _pct(panier_cur, panier_prev)
    taux_rec      = round(nb_rec / max(ventes_cur, 1) * 100, 1)

    def _score_growth(g):
        if g > 10:  return 34
        if g > 0:   return 24
        if g > -10: return 12
        return 0

    def _score_rec(r):
        if r < 2:  return 32
        if r < 5:  return 22
        if r < 10: return 10
        return 0

    s1 = _score_growth(ca_growth)
    s2 = _score_rec(taux_rec)
    s3 = _score_growth(panier_growth)
    total = min(s1 + s2 + s3, 100)

    def _label(score):
        if score >= 75: return {"label": "EXCELLENT", "couleur": "#38A169", "emoji": "🟢"}
        if score >= 50: return {"label": "BON",       "couleur": "#3182CE", "emoji": "🔵"}
        if score >= 25: return {"label": "MODÉRÉ",    "couleur": "#D69E2E", "emoji": "🟡"}
        return              {"label": "CRITIQUE",  "couleur": "#E53E3E", "emoji": "🔴"}

    def _trend(g):
        if g > 5:   return "↑ En hausse"
        if g < -5:  return "↓ En baisse"
        return "→ Stable"

    fmt = lambda ym: f"{ym[1]:02d}/{ym[0]}"
    label_cur  = f"{fmt(cur_months[0])} → {fmt(cur_months[-1])}"
    label_prev = f"{fmt(prev_months[0])} → {fmt(prev_months[-1])}"

    return {
        "score":  total,
        "status": _label(total),
        "sous_indicateurs": [
            {"nom": "Croissance CA",          "score": s1, "max": 34,
             "valeur": f"{ca_growth:+.1f}%",     "tendance": _trend(ca_growth)},
            {"nom": "Taux de réclamation",    "score": s2, "max": 32,
             "valeur": f"{taux_rec:.1f}%",        "tendance": "Faible = bon"},
            {"nom": "Croissance panier moy.", "score": s3, "max": 34,
             "valeur": f"{panier_growth:+.1f}%",  "tendance": _trend(panier_growth)},
        ],
        "periode_cur":     label_cur,
        "periode_prev":    label_prev,
        "window":          window,
        "ca_periode_cur":  round(ca_cur,  2),
        "ca_periode_prev": round(ca_prev, 2),
        "mois_predits":    [f"{m:02d}/{y}" for (y, m) in mois_predits],
    }


# ─────────────────────────────────────────────────────────────────────────────
# 3. PRÉVISION DEMANDE PAR PRODUIT — ARIMA + RÉAPPROVISIONNEMENT
# ─────────────────────────────────────────────────────────────────────────────

def _arima_forecast(series: list, periods: int = 1) -> float:
    """ARIMA(1,1,0) sur une série, fallback Moving Average si données insuffisantes."""
    if len(series) >= 6:
        try:
            from statsmodels.tsa.arima.model import ARIMA
            model = ARIMA(series, order=(1, 1, 0))
            fitted = model.fit()
            return max(float(fitted.forecast(periods).iloc[-1]), 0)
        except Exception:
            pass
    return max(float(np.mean(series[-3:])) if len(series) >= 3 else float(np.mean(series)), 0)


def get_forecast_reappro(top_n: int = 25) -> list:
    """
    Pour chaque produit (top N par CA) :
      1. Charge l'historique mensuel de CA
      2. Prédit le CA du mois prochain via ARIMA (fallback MA)
      3. Convertit en quantité : qty_forecast = ca_forecast / prix_moyen
      4. Compare au stock actuel → génère une recommandation de commande
    """
    df = query_df("""
        SELECT
            p.nom           AS produit,
            p.categorie,
            p.prix,
            p.en_stock,
            t.yearr         AS annee,
            t.month         AS mois,
            SUM(v.montant_ht)   AS ca_ht,
            COUNT(v.pk_vente)   AS nb_ventes
        FROM fact_ventes v
        JOIN dim_produit  p ON v.fk_produit = p.id_produit
        JOIN dim_temp     t ON v.fk_date    = t.pk_date
        GROUP BY p.nom, p.categorie, p.prix, p.en_stock, t.yearr, t.month
        ORDER BY p.nom, t.yearr, t.month
    """)

    if df.empty:
        return []

    top_produits = df.groupby("produit")["ca_ht"].sum().nlargest(top_n).index.tolist()
    results = []

    for produit in top_produits:
        sub     = df[df["produit"] == produit].copy()
        serie   = sub["ca_ht"].astype(float).tolist()
        prix    = float(sub["prix"].iloc[0])
        en_stock = bool(sub["en_stock"].iloc[0])
        categorie = sub["categorie"].iloc[0]

        ca_forecast = _arima_forecast(serie, periods=1)
        qty_forecast = round(ca_forecast / prix, 1) if prix > 0 else 0

        ca_actuel   = float(serie[-1]) if serie else 0
        tendance    = round((ca_forecast - ca_actuel) / ca_actuel * 100, 1) if ca_actuel > 0 else 0

        # Logique de réapprovisionnement
        qty_stock = 1 if en_stock else 0           # proxy binaire (pas de stock réel)
        qty_recommandee = max(round(qty_forecast * 1.2) - qty_stock, 0)  # +20% buffer

        if not en_stock and qty_forecast > 0:
            urgence = "🔴 URGENT"
            action  = f"Commander {int(qty_recommandee)} unités immédiatement"
        elif tendance > 20:
            urgence = "🟠 PRIORITAIRE"
            action  = f"Commander {int(qty_recommandee)} unités avant le pic"
        elif tendance > 0:
            urgence = "🟡 SURVEILLER"
            action  = f"Prévoir {int(qty_recommandee)} unités en stock"
        else:
            urgence = "🟢 OK"
            action  = "Pas de réapprovisionnement nécessaire"

        results.append({
            "produit":           produit,
            "categorie":         categorie,
            "prix":              round(prix, 2),
            "en_stock":          en_stock,
            "ca_historique":     round(float(sum(serie)), 2),
            "ca_dernier_mois":   round(ca_actuel, 2),
            "ca_forecast_m1":    round(ca_forecast, 2),
            "qty_forecast_m1":   qty_forecast,
            "tendance_pct":      tendance,
            "qty_recommandee":   int(qty_recommandee),
            "montant_commande":  round(qty_recommandee * prix, 2),
            "urgence":           urgence,
            "action":            action,
            "methode":           "ARIMA" if len(serie) >= 6 else "Moyenne Mobile",
        })

    results.sort(key=lambda x: (x["urgence"] != "🔴 URGENT",
                                 x["urgence"] != "🟠 PRIORITAIRE",
                                 -x["ca_forecast_m1"]))
    return results


# ─────────────────────────────────────────────────────────────────────────────
# 4. SIMULATEUR "ET SI ?" — ÉLASTICITÉ-PRIX
# ─────────────────────────────────────────────────────────────────────────────

def simulate_whatif(categorie: str, variation_prix_pct: float, periods: int = 3) -> dict:
    """
    Simule l'impact d'une variation de prix sur le CA futur.

    Élasticité calculée via fact_livraison (quantity + total → prix unitaire réel).
    Si pas de données livraison : élasticité standard par catégorie (-0.8 à -1.5).
    """
    # ── Élasticité depuis les données réelles de livraison ───────────────────
    df_liv = query_df("""
        SELECT
            l.quantity,
            l.total,
            p.categorie,
            CASE WHEN l.quantity > 0 THEN l.total::float / l.quantity ELSE NULL END AS prix_unitaire
        FROM fact_livraison l
        JOIN dim_produit p ON l.fk_produit = p.id_produit
        WHERE l.quantity > 0 AND l.total > 0
          AND (:cat = 'Toutes' OR p.categorie = :cat)
    """, {"cat": categorie})

    elasticite_std = {
        "Céramiques": -0.9, "Bijoux": -1.2, "Textiles": -0.7,
        "Shop": -1.0, "Maroquinerie": -0.8,
    }
    elasticite        = elasticite_std.get(categorie, -1.0)
    source_elasticite = "standard (table sectorielle)"

    if len(df_liv) >= 10:
        df_liv = df_liv.dropna(subset=["prix_unitaire"])
        if len(df_liv) >= 10:
            log_prix = np.log(df_liv["prix_unitaire"].clip(lower=0.01))
            log_qty  = np.log(df_liv["quantity"].clip(lower=0.01))
            corr = np.corrcoef(log_prix, log_qty)
            if corr.shape == (2, 2):
                e_calcule = float(corr[0, 1]) * (log_qty.std() / log_prix.std())
                # L'élasticité-prix doit être ≤ 0 (bien normal : hausse prix → baisse demande).
                # Si la valeur calculée est positive (corrélation spurieuse due aux effets
                # saisonniers ou au mix produits), on conserve la valeur standard.
                if e_calcule < 0:
                    elasticite = round(e_calcule, 2)
                    source_elasticite = "calculée depuis l'historique livraisons"
                else:
                    source_elasticite = "standard (corrélation positive non fiable dans les données)"

    # ── CA actuel de la catégorie ─────────────────────────────────────────────
    df_ca = query_df("""
        SELECT COALESCE(SUM(v.montant_ht), 0) AS ca,
               COUNT(v.pk_vente)              AS nb_ventes
        FROM fact_ventes v
        JOIN dim_produit p ON v.fk_produit = p.id_produit
        WHERE :cat = 'Toutes' OR p.categorie = :cat
    """, {"cat": categorie})

    ca_actuel  = float(df_ca["ca"].iloc[0])
    nb_ventes  = int(df_ca["nb_ventes"].iloc[0])
    panier_moy = ca_actuel / nb_ventes if nb_ventes > 0 else 0

    # ── Simulation ────────────────────────────────────────────────────────────
    # Formule : CA_nouveau = CA × (1 + ε·Δp%) × (1 + Δp%)
    # ε est toujours ≤ 0 → une hausse de prix réduit toujours le volume
    var_pct      = variation_prix_pct / 100
    delta_volume = elasticite * var_pct          # toujours de signe opposé à var_pct
    nouveau_ca   = ca_actuel * (1 + delta_volume) * (1 + var_pct)
    impact_ca    = nouveau_ca - ca_actuel
    impact_pct   = round(impact_ca / ca_actuel * 100, 1) if ca_actuel > 0 else 0

    marge_std   = 0.20
    marge_avant = ca_actuel * marge_std
    marge_apres = nouveau_ca * marge_std

    # ── Signal & recommandation contextualisés ─────────────────────────────────
    hausse_prix = variation_prix_pct > 0
    elastique   = abs(elasticite) > 1    # |ε|>1 : la demande est très sensible au prix

    if impact_ca > 0:
        signal = "🟢 Favorable"
        if hausse_prix and not elastique:
            recommandation = (
                f"Produit peu élastique (ε={elasticite}) : la hausse de prix compense "
                f"la légère baisse de volume ({delta_volume*100:.1f}%) et le CA augmente "
                f"de {impact_pct:.1f}%. Attention toutefois à la fidélisation client."
            )
        else:
            recommandation = (
                f"La baisse de prix génère suffisamment de volume supplémentaire "
                f"({abs(delta_volume*100):.1f}%) pour augmenter le CA de {impact_pct:.1f}%."
            )
    else:
        signal = "🔴 Défavorable"
        if hausse_prix and elastique:
            recommandation = (
                f"Produit élastique (ε={elasticite}) : la hausse de {variation_prix_pct:+.0f}% "
                f"fait chuter le volume de {abs(delta_volume*100):.1f}%, ce qui réduit le CA "
                f"de {abs(impact_pct):.1f}%. Évitez cette augmentation ou ciblez uniquement "
                "un segment premium."
            )
        elif hausse_prix and not elastique:
            recommandation = (
                f"Malgré une faible élasticité (ε={elasticite}), la hausse de prix entraîne "
                f"une perte nette de CA de {abs(impact_pct):.1f}%. Testez d'abord sur un "
                "sous-ensemble de produits."
            )
        elif not hausse_prix and not elastique:
            recommandation = (
                f"Produit peu élastique (ε={elasticite}) : la baisse de prix réduit le CA "
                f"de {abs(impact_pct):.1f}% sans gain de volume suffisant. "
                "Préférez une promotion courte et ciblée plutôt qu'une baisse permanente."
            )
        else:
            recommandation = (
                f"La baisse de prix n'attire pas assez de volume pour compenser. "
                f"Impact CA estimé : {impact_pct:.1f}%."
            )

    return {
        "categorie":          categorie,
        "variation_prix":     f"{variation_prix_pct:+.0f}%",
        "elasticite":         round(elasticite, 2),
        "elasticite_label":   "Élastique (|ε|>1)" if elastique else "Peu élastique (|ε|<1)",
        "source_elasticite":  source_elasticite,
        "scenario_sans":      round(ca_actuel, 2),
        "scenario_avec":      round(nouveau_ca, 2),
        "impact_ca":          round(impact_ca, 2),
        "impact_pct":         impact_pct,
        "marge_avant":        round(marge_avant, 2),
        "marge_apres":        round(marge_apres, 2),
        "delta_volume_pct":   round(delta_volume * 100, 1),
        "signal":             signal,
        "recommandation":     recommandation,
        "nb_ventes":          nb_ventes,
        "panier_moyen":       round(panier_moy, 2),
    }
