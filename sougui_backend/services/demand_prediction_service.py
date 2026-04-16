"""
services/demand_prediction_service.py
======================================
Prédiction de la demande par produit et par période.

Variables d'entrée :
  - Historique quantités (fact_livraison.quantity)
  - CA par produit / période (fact_livraison.total)
  - Saison : mois, trimestre, encodage cyclique sin/cos
  - Catégorie de produit
  - Zone géographique (région dominante du produit)

Variable cible : quantite_vendue (agrégée par mois)

Modèles :
  1. Régression Linéaire (sklearn)
  2. Random Forest Regressor (sklearn)
  3. ARIMA(1,1,1) (statsmodels)
"""

import numpy as np
import pandas as pd
from config.database import query_df

# ─────────────────────────────────────────────────────────────────────────────
# Chargement des données
# ─────────────────────────────────────────────────────────────────────────────

def get_products() -> list:
    """Retourne la liste des produits ayant des livraisons, avec leur catégorie."""
    df = query_df("""
        SELECT DISTINCT p.id_produit, p.nom, p.categorie
        FROM dim_produit p
        JOIN fact_livraison fl ON fl.fk_produit = p.id_produit
        WHERE fl.quantity > 0
        ORDER BY p.nom
    """)
    return df.to_dict(orient="records")


def _load_product_series(produit_id: int) -> pd.DataFrame:
    """
    Charge l'historique mensuel agrégé pour un produit.
    Inclut : qty, ca, mois, trimestre, année, région dominante.
    """
    df = query_df("""
        SELECT
            t.yearr       AS annee,
            t.month       AS mois,
            t.trimestre,
            p.categorie,
            dl.region,
            SUM(fl.quantity)     AS qty,
            COALESCE(SUM(fl.total), 0) AS ca
        FROM fact_livraison fl
        JOIN dim_temp        t  ON fl.fk_date   = t.pk_date
        JOIN dim_produit     p  ON fl.fk_produit = p.id_produit
        JOIN dim_localisation dl ON fl.fk_ville  = dl.id
        WHERE p.id_produit = :pid AND fl.quantity > 0
        GROUP BY t.yearr, t.month, t.trimestre, p.categorie, dl.region
        ORDER BY t.yearr, t.month
    """, {"pid": produit_id})

    if df.empty:
        return df

    # Agrégation région → prendre la plus fréquente comme feature globale
    region_dom = df.groupby("region")["qty"].sum().idxmax()
    df_agg = df.groupby(["annee", "mois", "trimestre", "categorie"]).agg(
        qty=("qty", "sum"), ca=("ca", "sum")
    ).reset_index()
    df_agg["region"] = region_dom
    df_agg = df_agg.sort_values(["annee", "mois"]).reset_index(drop=True)
    return df_agg


# ─────────────────────────────────────────────────────────────────────────────
# Feature Engineering
# ─────────────────────────────────────────────────────────────────────────────

def _build_features(df: pd.DataFrame) -> pd.DataFrame:
    """Construit les features à partir de l'historique mensuel."""
    df = df.copy()
    # Encodage cyclique du mois
    df["mois_sin"] = np.sin(2 * np.pi * df["mois"] / 12)
    df["mois_cos"] = np.cos(2 * np.pi * df["mois"] / 12)
    # Catégorie encodée
    df["cat_code"] = pd.Categorical(df["categorie"]).codes
    # Région encodée
    df["region_code"] = pd.Categorical(df["region"]).codes
    # Lag features
    df["qty_lag1"] = df["qty"].shift(1)
    df["qty_lag2"] = df["qty"].shift(2)
    df["qty_lag3"] = df["qty"].shift(3)
    df["qty_ma3"]  = df["qty"].shift(1).rolling(3).mean()
    df["qty_ma6"]  = df["qty"].shift(1).rolling(6).mean()
    return df.dropna().reset_index(drop=True)


FEATURES = ["mois", "mois_sin", "mois_cos", "trimestre", "annee",
            "cat_code", "region_code", "qty_lag1", "qty_lag2", "qty_lag3",
            "qty_ma3", "qty_ma6", "ca"]

# ─────────────────────────────────────────────────────────────────────────────
# Métriques
# ─────────────────────────────────────────────────────────────────────────────

def _metrics(y_true, y_pred) -> dict:
    y_true = np.array(y_true, dtype=float)
    y_pred = np.array(y_pred, dtype=float)
    mae  = float(np.mean(np.abs(y_true - y_pred)))
    rmse = float(np.sqrt(np.mean((y_true - y_pred) ** 2)))
    ss_res = np.sum((y_true - y_pred) ** 2)
    ss_tot = np.sum((y_true - np.mean(y_true)) ** 2)
    r2 = float(1 - ss_res / ss_tot) if ss_tot > 0 else 0.0
    return {"mae": round(mae, 2), "rmse": round(rmse, 2), "r2": round(r2, 3)}


# ─────────────────────────────────────────────────────────────────────────────
# Modèles ML (Linear + Random Forest)
# ─────────────────────────────────────────────────────────────────────────────

def _train_ml(df_feat: pd.DataFrame, periods: int, model_type: str) -> dict:
    from sklearn.linear_model import LinearRegression
    from sklearn.ensemble import RandomForestRegressor

    X = df_feat[FEATURES].values
    y = df_feat["qty"].values

    # Train / test split (80 / 20, min 1 point de test)
    split = max(int(len(X) * 0.8), len(X) - 3)
    X_tr, X_te = X[:split], X[split:]
    y_tr, y_te = y[:split], y[split:]

    if model_type == "linear":
        model = LinearRegression()
    else:
        model = RandomForestRegressor(n_estimators=100, random_state=42)

    model.fit(X_tr, y_tr)
    y_hat_te = model.predict(X_te)
    metriques = _metrics(y_te, y_hat_te) if len(y_te) > 0 else {"mae": None, "rmse": None, "r2": None}

    # Prévision future
    last = df_feat.iloc[-1].copy()
    forecasts = []
    for _ in range(periods):
        next_mois   = int(last["mois"]) % 12 + 1
        next_annee  = int(last["annee"]) + (1 if next_mois == 1 else 0)
        next_trim   = (next_mois - 1) // 3 + 1
        next_sin    = np.sin(2 * np.pi * next_mois / 12)
        next_cos    = np.cos(2 * np.pi * next_mois / 12)
        last_qty    = float(last["qty"])
        row = {
            "mois": next_mois, "mois_sin": next_sin, "mois_cos": next_cos,
            "trimestre": next_trim, "annee": next_annee,
            "cat_code": last["cat_code"], "region_code": last["region_code"],
            "qty_lag1": last_qty,
            "qty_lag2": float(last["qty_lag1"]),
            "qty_lag3": float(last["qty_lag2"]),
            "qty_ma3":  float(last["qty_ma3"]),
            "qty_ma6":  float(last["qty_ma6"]),
            "ca":       float(last["ca"]),
        }
        pred = float(max(model.predict([[row[f] for f in FEATURES]])[0], 0))
        forecasts.append({"mois": next_mois, "annee": next_annee, "qty_pred": round(pred, 1)})
        # Mise à jour du dernier point
        last = pd.Series({**last, **row, "qty": pred, "qty_lag1": pred,
                          "qty_lag2": last_qty, "qty_lag3": float(last["qty_lag1"]),
                          "qty_ma3": (pred + last_qty + float(last["qty_lag1"])) / 3,
                          "qty_ma6": last["qty_ma6"]})

    return {"metriques": metriques, "forecasts": forecasts}


# ─────────────────────────────────────────────────────────────────────────────
# ARIMA
# ─────────────────────────────────────────────────────────────────────────────

def _train_arima(df_agg: pd.DataFrame, periods: int) -> dict:
    from statsmodels.tsa.arima.model import ARIMA

    series = df_agg["qty"].astype(float).tolist()
    if len(series) < 4:
        return {"metriques": {"mae": None, "rmse": None, "r2": None}, "forecasts": []}

    # Test split
    split = max(int(len(series) * 0.8), len(series) - 3)
    train, test = series[:split], series[split:]

    try:
        model = ARIMA(train, order=(1, 1, 1)).fit()
        y_hat = list(model.forecast(steps=len(test)))
        metriques = _metrics(test, y_hat) if test else {"mae": None, "rmse": None, "r2": None}
    except Exception:
        metriques = {"mae": None, "rmse": None, "r2": None}

    # Prévision complète
    try:
        model_full = ARIMA(series, order=(1, 1, 1)).fit()
        fcast = model_full.forecast(steps=periods)
    except Exception:
        fcast = [float(np.mean(series[-3:])) for _ in range(periods)]

    last_annee = int(df_agg["annee"].iloc[-1])
    last_mois  = int(df_agg["mois"].iloc[-1])
    forecasts = []
    for val in fcast:
        last_mois += 1
        if last_mois > 12:
            last_mois = 1; last_annee += 1
        forecasts.append({"mois": last_mois, "annee": last_annee, "qty_pred": round(max(float(val), 0), 1)})

    return {"metriques": metriques, "forecasts": forecasts}


# ─────────────────────────────────────────────────────────────────────────────
# Point d'entrée principal — résultat direct avec le meilleur modèle
# ─────────────────────────────────────────────────────────────────────────────

def predict_demand(produit_id: int, periods: int = 6) -> dict:
    """
    Entraîne les 3 modèles, sélectionne automatiquement le meilleur (RMSE),
    et retourne uniquement ses prévisions + l'historique.
    """
    df_agg  = _load_product_series(produit_id)
    if df_agg.empty:
        raise ValueError("Aucune donnée de livraison pour ce produit.")

    df_feat   = _build_features(df_agg)
    enough_ml = len(df_feat) >= 6

    # ── Historique formaté ───────────────────────────────────────────────────
    historique = [
        {
            "periode": f"{int(r.annee)}-{int(r.mois):02d}",
            "label":   f"{int(r.mois):02d}/{int(r.annee)}",
            "qty":     float(r.qty),
            "ca":      float(r.ca),
        }
        for r in df_agg.itertuples()
    ]

    # ── Entraîner les modèles disponibles ────────────────────────────────────
    resultats = {}
    if enough_ml:
        resultats["Régression Linéaire"] = _train_ml(df_feat, periods, "linear")
        resultats["Random Forest"]       = _train_ml(df_feat, periods, "rf")
    resultats["ARIMA"] = _train_arima(df_agg, periods)

    # ── Sélection automatique : meilleur RMSE ────────────────────────────────
    valid = {k: v["metriques"]["rmse"] for k, v in resultats.items()
             if v["metriques"]["rmse"] is not None}
    best_model = min(valid, key=valid.get) if valid else "ARIMA"
    best = resultats[best_model]

    # ── Prévisions du meilleur modèle ────────────────────────────────────────
    forecasts = [
        {
            "periode": f"{f['annee']}-{f['mois']:02d}",
            "label":   f"{f['mois']:02d}/{f['annee']}",
            "qty_pred": f["qty_pred"],
        }
        for f in best["forecasts"]
    ]

    # ── Tendance globale ─────────────────────────────────────────────────────
    qty_preds  = [f["qty_pred"] for f in forecasts]
    qty_hist   = [h["qty"]      for h in historique]

    moy_hist_rec = float(np.mean(qty_hist[-3:])) if qty_hist else 0.0
    moy_pred     = float(np.mean(qty_preds))      if qty_preds else 0.0
    tendance_pct = round((moy_pred - moy_hist_rec) / moy_hist_rec * 100, 1) if moy_hist_rec > 0 else 0.0
    tendance     = "↑ Hausse" if tendance_pct > 3 else ("↓ Baisse" if tendance_pct < -3 else "→ Stable")

    # ── Insights métier (non techniques) ─────────────────────────────────────
    total_prevu   = round(sum(qty_preds), 1) if qty_preds else 0
    total_passe   = round(sum(qty_hist[-periods:]), 1) if len(qty_hist) >= periods else round(sum(qty_hist), 1)
    vs_passe_pct  = round((total_prevu - total_passe) / total_passe * 100, 1) if total_passe > 0 else 0.0

    # Pic et creux de la prévision
    pic_idx    = int(np.argmax(qty_preds))   if qty_preds else 0
    creux_idx  = int(np.argmin(qty_preds))   if qty_preds else 0
    pic_prevu  = {"label": forecasts[pic_idx]["label"],   "qty": qty_preds[pic_idx]}   if forecasts else None
    creux_prevu= {"label": forecasts[creux_idx]["label"], "qty": qty_preds[creux_idx]} if forecasts else None

    # Stock de sécurité : max mensuel prévu + 20 % de marge
    stock_securite = round(max(qty_preds) * 1.20) if qty_preds else 0

    # CA estimé : prix moyen de l'historique × quantité prévue
    prix_moyen = float(df_agg["ca"].sum() / df_agg["qty"].sum()) if df_agg["qty"].sum() > 0 else 0.0
    ca_estime  = round(prix_moyen * total_prevu, 2)

    # Mois conseillé pour s'approvisionner = mois avant le pic
    if forecasts and pic_idx > 0:
        mois_appro = forecasts[pic_idx - 1]["label"]
    elif forecasts:
        mois_appro = forecasts[0]["label"]
    else:
        mois_appro = "—"

    # Conseil naturel selon la tendance
    if tendance_pct > 10:
        conseil = (f"La demande est en forte hausse (+{tendance_pct}%). "
                   f"Renforcez vos stocks avant {mois_appro} pour éviter les ruptures.")
    elif tendance_pct > 3:
        conseil = (f"Légère hausse attendue ({tendance_pct}%). "
                   f"Prévoyez un réapprovisionnement avant {pic_prevu['label'] if pic_prevu else '—'}.")
    elif tendance_pct < -10:
        conseil = (f"Forte baisse prévue ({tendance_pct}%). "
                   f"Réduisez vos commandes et écoulez le stock en {creux_prevu['label'] if creux_prevu else '—'}.")
    elif tendance_pct < -3:
        conseil = (f"Légère baisse anticipée ({tendance_pct}%). "
                   "Adaptez vos commandes à la baisse et évitez le surstock.")
    else:
        conseil = ("La demande reste stable. Maintenez votre rythme de commandes habituel "
                   "et surveillez le pic prévu.")

    return {
        "produit_id":         produit_id,
        "nb_mois_historique": len(historique),
        "periods":            periods,
        "modele_utilise":     best_model,
        "tendance":           tendance,
        "tendance_pct":       tendance_pct,
        "historique":         historique,
        "forecasts":          forecasts,
        # Insights métier
        "total_prevu":        total_prevu,
        "total_passe":        total_passe,
        "vs_passe_pct":       vs_passe_pct,
        "pic_prevu":          pic_prevu,
        "creux_prevu":        creux_prevu,
        "stock_securite":     stock_securite,
        "ca_estime":          ca_estime,
        "mois_appro":         mois_appro,
        "conseil":            conseil,
        "prix_moyen_unitaire": round(prix_moyen, 2),
    }
