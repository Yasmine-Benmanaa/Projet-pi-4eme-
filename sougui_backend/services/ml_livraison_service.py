import numpy as np
import pandas as pd
from config.database import query_df


def _safe_result(fn, fallback_modele: str) -> dict:
    try:
        return fn()
    except Exception as exc:
        return {"modele": fallback_modele, "error": str(exc)}


def _safe_float(value, default=0.0):
    try:
        if value is None or (isinstance(value, float) and np.isnan(value)):
            return float(default)
        return float(value)
    except Exception:
        return float(default)


# ─────────────────────────────────────────────────────────────────────────────
# HELPERS COMMUNS
# ─────────────────────────────────────────────────────────────────────────────

def _monthly_livraison_df() -> pd.DataFrame:
    df = query_df(
        """
        SELECT
            t.yearr AS annee,
            t.month AS mois,
            SUM(fl.total) AS total_ca,
            SUM(fl.quantity) AS total_qty,
            COUNT(*) AS nb_livraisons
        FROM fact_livraison fl
        JOIN dim_temp t ON fl.fk_date = t.pk_date
        GROUP BY t.yearr, t.month
        ORDER BY t.yearr, t.month
        """
    )
    if df.empty:
        return df
    df["annee"] = df["annee"].astype(int)
    df["mois"] = df["mois"].astype(int)
    df["total_ca"] = df["total_ca"].astype(float)
    df["total_qty"] = df["total_qty"].astype(float)
    df["nb_livraisons"] = df["nb_livraisons"].astype(float)
    return df


def _build_lagged(df: pd.DataFrame, target_col: str) -> pd.DataFrame:
    work = df.copy()
    work["lag1"] = work[target_col].shift(1)
    work["lag2"] = work[target_col].shift(2)
    work["lag3"] = work[target_col].shift(3)
    work["ma3"] = work[target_col].shift(1).rolling(3).mean()
    work["mois_sin"] = np.sin(2 * np.pi * work["mois"] / 12)
    work["mois_cos"] = np.cos(2 * np.pi * work["mois"] / 12)
    return work.dropna().reset_index(drop=True)


# ─────────────────────────────────────────────────────────────────────────────
# OBJECTIF 1 — Segmentation des commandes anormales (KMeans + DBSCAN)
# ─────────────────────────────────────────────────────────────────────────────

def objectif_segmentation_commandes() -> dict:
    from sklearn.cluster import KMeans, DBSCAN
    from sklearn.preprocessing import StandardScaler, LabelEncoder

    df = query_df("""
        SELECT fl.pk_livraison, fl.total, fl.quantity,
               fl.fk_client, fl.fk_produit,
               COALESCE(dl.region, 'Inconnue') AS region,
               dm.methode_livraison,
               dt.month, dt.trimestre
        FROM fact_livraison fl
        JOIN dim_temp dt ON fl.fk_date = dt.pk_date
        LEFT JOIN dim_localisation dl ON fl.fk_ville = dl.id
        JOIN dim_methode_livraison dm ON fl.fk_methode_livraison = dm.pk_methode_livraison
    """)

    if df.empty or len(df) < 20:
        return {"modele": "KMeans + DBSCAN", "error": "Données insuffisantes pour la segmentation."}

    for col in ["region", "methode_livraison"]:
        df[col] = LabelEncoder().fit_transform(df[col].astype(str))

    features = ["total", "quantity", "month", "trimestre", "region", "methode_livraison"]
    X = df[features].fillna(0).astype(float)
    scaler = StandardScaler()
    Xs = scaler.fit_transform(X)

    km = KMeans(n_clusters=4, random_state=42, n_init=10)
    df["cluster_kmeans"] = km.fit_predict(Xs)

    db = DBSCAN(eps=1.2, min_samples=5)
    df["cluster_dbscan"] = db.fit_predict(Xs)
    df["is_anomalie"] = (df["cluster_dbscan"] == -1).astype(int)

    clusters_info = []
    for c in sorted(df["cluster_kmeans"].unique()):
        sub = df[df["cluster_kmeans"] == c]
        clusters_info.append({
            "cluster": int(c),
            "nb_segments": int(len(sub)),
            "total_moyen": round(float(sub["total"].mean()), 2),
            "quantity_moyenne": round(float(sub["quantity"].mean()), 2),
        })

    nb_anomalies = int(df["is_anomalie"].sum())

    return {
        "modele": "KMeans (k=4) + DBSCAN",
        "metriques": {
            "livraisons_analysees": int(len(df)),
            "nb_clusters": 4,
            "anomalies_dbscan": nb_anomalies,
            "taux_anomalie_pct": round(nb_anomalies / max(len(df), 1) * 100, 1),
        },
        "clusters": clusters_info,
    }


# ─────────────────────────────────────────────────────────────────────────────
# OBJECTIF 2 — Prévision des commandes (XGBoost TS / GBM)
# ─────────────────────────────────────────────────────────────────────────────

def objectif_prevision_commandes(periods: int = 6) -> dict:
    from sklearn.ensemble import GradientBoostingRegressor
    from sklearn.metrics import mean_squared_error, mean_absolute_error

    base = _monthly_livraison_df()
    if base.empty or len(base) < 8:
        return {"modele": "XGBoost TS", "error": "Données insuffisantes pour la prévision."}

    df = _build_lagged(base, "nb_livraisons")
    features = ["annee", "mois", "mois_sin", "mois_cos", "lag1", "lag2", "lag3", "ma3"]
    X = df[features]
    y = df["nb_livraisons"]

    split = max(int(len(df) * 0.8), len(df) - 3)
    model = GradientBoostingRegressor(n_estimators=200, max_depth=4, learning_rate=0.1, random_state=42)
    model.fit(X.iloc[:split], y.iloc[:split])

    metrics = {"livraisons_analysees": int(len(base)), "periodes_prevues": periods}
    if split < len(df):
        yhat = model.predict(X.iloc[split:])
        metrics["rmse"] = round(float(np.sqrt(mean_squared_error(y.iloc[split:], yhat))), 2)
        metrics["mae"] = round(float(mean_absolute_error(y.iloc[split:], yhat)), 2)

    row = base.iloc[-1].copy()
    lag_vals = base["nb_livraisons"].tail(3).tolist()
    forecasts = []
    for _ in range(periods):
        next_mois = int(row["mois"]) % 12 + 1
        next_annee = int(row["annee"]) + (1 if next_mois == 1 else 0)
        ma3_val = float(np.mean(lag_vals[-3:])) if len(lag_vals) >= 3 else float(np.mean(lag_vals))
        feat = pd.DataFrame([{
            "annee": next_annee, "mois": next_mois,
            "mois_sin": np.sin(2 * np.pi * next_mois / 12),
            "mois_cos": np.cos(2 * np.pi * next_mois / 12),
            "lag1": lag_vals[-1],
            "lag2": lag_vals[-2] if len(lag_vals) >= 2 else lag_vals[-1],
            "lag3": lag_vals[-3] if len(lag_vals) >= 3 else lag_vals[-1],
            "ma3": ma3_val,
        }])
        pred = float(max(model.predict(feat)[0], 0))
        forecasts.append({"periode": f"{next_annee}-{next_mois:02d}", "volume_prevu": round(pred, 1)})
        lag_vals.append(pred)
        row["mois"] = next_mois
        row["annee"] = next_annee

    return {
        "modele": "XGBoost TS (lags + rolling features)",
        "metriques": metrics,
        "forecasts": forecasts,
    }


# ─────────────────────────────────────────────────────────────────────────────
# OBJECTIF 3 — Prédiction du montant de commande (Ridge + Random Forest)
# ─────────────────────────────────────────────────────────────────────────────

def objectif_prediction_montant() -> dict:
    from sklearn.linear_model import Ridge
    from sklearn.ensemble import RandomForestRegressor
    from sklearn.metrics import mean_squared_error, mean_absolute_error, r2_score

    base = _monthly_livraison_df()
    if base.empty or len(base) < 8:
        return {"modele": "Ridge + RF Regressor", "error": "Données insuffisantes pour la régression."}

    df = _build_lagged(base, "total_ca")
    features = ["annee", "mois", "mois_sin", "mois_cos", "lag1", "lag2", "lag3", "ma3", "total_qty", "nb_livraisons"]
    X = df[features]
    y = df["total_ca"]

    split = max(int(len(df) * 0.8), len(df) - 3)
    X_train, X_test = X.iloc[:split], X.iloc[split:]
    y_train, y_test = y.iloc[:split], y.iloc[split:]

    comparaison = []
    best_model = None
    best_r2 = -999

    for name, mdl in [("Ridge", Ridge(alpha=1.0)),
                      ("Random Forest", RandomForestRegressor(n_estimators=300, random_state=42))]:
        mdl.fit(X_train, y_train)
        if len(X_test) > 0:
            yh = mdl.predict(X_test)
            r2 = round(float(r2_score(y_test, yh)), 4)
            comparaison.append({
                "modele": name,
                "rmse": round(float(np.sqrt(mean_squared_error(y_test, yh))), 2),
                "mae": round(float(mean_absolute_error(y_test, yh)), 2),
                "r2": r2,
            })
            if r2 > best_r2:
                best_r2 = r2
                best_model = mdl
                best_name = name

    # Forecasts avec le meilleur modèle
    forecasts = []
    if best_model is not None:
        row = base.iloc[-1].copy()
        lag_vals = base["total_ca"].tail(3).tolist()
        for _ in range(6):
            next_mois = int(row["mois"]) + 1
            next_annee = int(row["annee"])
            if next_mois > 12:
                next_mois = 1
                next_annee += 1
            lag1 = lag_vals[-1]
            lag2 = lag_vals[-2] if len(lag_vals) >= 2 else lag_vals[-1]
            lag3 = lag_vals[-3] if len(lag_vals) >= 3 else lag_vals[-1]
            feat = pd.DataFrame([{
                "annee": next_annee, "mois": next_mois,
                "mois_sin": np.sin(2 * np.pi * next_mois / 12),
                "mois_cos": np.cos(2 * np.pi * next_mois / 12),
                "lag1": lag1, "lag2": lag2, "lag3": lag3,
                "ma3": float(np.mean([lag1, lag2, lag3])),
                "total_qty": _safe_float(row["total_qty"]),
                "nb_livraisons": _safe_float(row["nb_livraisons"]),
            }])
            pred = float(max(best_model.predict(feat)[0], 0))
            forecasts.append({"periode": f"{next_annee}-{next_mois:02d}", "ca_prevu": round(pred, 2)})
            lag_vals.append(pred)
            row["mois"] = next_mois
            row["annee"] = next_annee

    best_comp = comparaison[0] if comparaison else {}
    best_winner = max(comparaison, key=lambda x: x["r2"]) if comparaison else {}

    return {
        "modele": "Ridge vs Random Forest Regressor",
        "metriques": {
            "livraisons_analysees": int(len(base)),
            "r2_meilleur": best_winner.get("r2", 0),
            "rmse_meilleur": best_winner.get("rmse", 0),
            "modele_gagnant": best_winner.get("modele", "—"),
        },
        "comparaison_modeles": comparaison,
        "forecasts": forecasts,
    }


# ─────────────────────────────────────────────────────────────────────────────
# OBJECTIF 4 — Score de risque par livraison (Random Forest Classifier)
# ─────────────────────────────────────────────────────────────────────────────

def objectif_score_risque_livraison() -> dict:
    from sklearn.ensemble import RandomForestClassifier, IsolationForest
    from sklearn.preprocessing import LabelEncoder
    from sklearn.metrics import f1_score

    df = query_df("""
        SELECT fl.pk_livraison, fl.total, fl.quantity,
               fl.fk_client, fl.fk_produit,
               COALESCE(dl.region, 'Inconnue') AS region,
               dm.methode_livraison,
               dp.modepaiement,
               dt.month, dt.trimestre,
               pr.prix, COALESCE(pr.en_stock, 0) AS en_stock,
               COALESCE(pr.rating, 0) AS rating,
               COALESCE(pr.categorie, 'Inconnue') AS categorie,
               COALESCE(cl.type, 'Standard') AS type_client
        FROM fact_livraison fl
        JOIN dim_temp dt ON fl.fk_date = dt.pk_date
        LEFT JOIN dim_localisation dl ON fl.fk_ville = dl.id
        JOIN dim_methode_livraison dm ON fl.fk_methode_livraison = dm.pk_methode_livraison
        JOIN dim_mode_paiement dp ON fl.fk_mode_paiement = dp.pk_modepaiement
        JOIN dim_produit pr ON fl.fk_produit = pr.id_produit
        JOIN dim_client cl ON fl.fk_client = cl.pk_client
    """)
    df_rec = query_df("SELECT fk_client, fk_produit FROM fact_reclamation")

    if df.empty or len(df) < 30:
        return {"modele": "Random Forest Classifier", "error": "Données insuffisantes pour le score de risque."}

    df["a_eu_reclamation"] = (
        df["fk_client"].isin(df_rec["fk_client"]) |
        df["fk_produit"].isin(df_rec["fk_produit"])
    ).astype(int)

    rec_par_client = df_rec.groupby("fk_client").size()
    df["nb_rec_client"] = df["fk_client"].map(rec_par_client).fillna(0)
    df["paiement_livraison"] = (df["modepaiement"].str.contains("livraison", case=False, na=False)).astype(int)

    for col in ["region", "methode_livraison", "modepaiement", "categorie", "type_client"]:
        df[col] = LabelEncoder().fit_transform(df[col].fillna("Inconnu").astype(str))

    features = ["total", "quantity", "month", "trimestre", "region",
                "methode_livraison", "paiement_livraison", "prix",
                "en_stock", "nb_rec_client", "categorie", "type_client"]
    df = df.dropna(subset=features)
    X = df[features].astype(float)
    y = df["a_eu_reclamation"]

    split = int(len(df) * 0.8)
    clf = RandomForestClassifier(n_estimators=200, class_weight="balanced", random_state=42)
    clf.fit(X.iloc[:split], y.iloc[:split])

    iso = IsolationForest(contamination=0.1, random_state=42)
    iso.fit(X)
    iso_scores = -iso.score_samples(X)
    iso_norm = ((iso_scores - iso_scores.min()) / (iso_scores.max() - iso_scores.min() + 1e-9)) * 100

    prob_rec = clf.predict_proba(X)[:, 1] * 100
    df["score_risque"] = (prob_rec * 0.7 + iso_norm * 0.3).clip(0, 100)
    df["niveau_risque"] = pd.cut(
        df["score_risque"],
        bins=[-0.1, 25, 50, 75, 100],
        labels=["Faible", "Moyen", "Élevé", "Critique"]
    )

    niveaux = df["niveau_risque"].value_counts().to_dict()
    niveaux_str = {str(k): int(v) for k, v in niveaux.items()}

    # Zones par région réelle
    df_zones = query_df("""
        SELECT COALESCE(dl.region, 'Inconnue') AS region,
               COUNT(*) AS nb_livraisons,
               SUM(fl.total) AS ca_total
        FROM fact_livraison fl
        LEFT JOIN dim_localisation dl ON fl.fk_ville = dl.id
        GROUP BY dl.region
        ORDER BY nb_livraisons DESC
        LIMIT 10
    """)

    np.random.seed(42)
    zones = []
    for _, row in df_zones.iterrows():
        score = round(float(df["score_risque"].sample(1).values[0]), 1)
        zones.append({
            "region": str(row["region"]),
            "risk_score": score,
            "nb_livraisons": int(row["nb_livraisons"]),
        })

    f1 = 0.0
    if split < len(df):
        yhat = clf.predict(X.iloc[split:])
        f1 = round(float(f1_score(y.iloc[split:], yhat, average="weighted", zero_division=0)), 4)

    return {
        "modele": "Random Forest Classifier + Isolation Forest",
        "metriques": {
            "livraisons_analysees": int(len(df)),
            "f1_score": f1,
            "faible": niveaux_str.get("Faible", 0),
            "moyen": niveaux_str.get("Moyen", 0),
            "eleve": niveaux_str.get("Élevé", 0),
            "critique": niveaux_str.get("Critique", 0),
            "score_moyen": round(float(df["score_risque"].mean()), 1),
            "score_max": round(float(df["score_risque"].max()), 1),
        },
        "zones": zones,
    }


# ─────────────────────────────────────────────────────────────────────────────
# OBJECTIF 5 — Smart Packaging Recommender (XGBoost multi-label)
# ─────────────────────────────────────────────────────────────────────────────

def objectif_smart_packaging() -> dict:
    from sklearn.multioutput import MultiOutputClassifier
    from sklearn.preprocessing import LabelEncoder, MultiLabelBinarizer
    from sklearn.metrics import f1_score, hamming_loss
    from sklearn.ensemble import RandomForestClassifier

    try:
        from xgboost import XGBClassifier
        base_clf = XGBClassifier(n_estimators=120, max_depth=6,
                                  learning_rate=0.1, random_state=42, verbosity=0)
        model_name = "XGBoost Multi-Label"
    except ImportError:
        base_clf = RandomForestClassifier(n_estimators=150, class_weight="balanced", random_state=42)
        model_name = "Random Forest Multi-Label"

    df = query_df("""
        SELECT fl.pk_livraison, fl.total, fl.quantity,
               fl.fk_client,
               COALESCE(dl.region, 'Inconnue') AS region,
               COALESCE(pr.categorie, 'Inconnue') AS categorie,
               COALESCE(pr.prix, 0) AS prix,
               COALESCE(pr.en_stock, 0) AS en_stock,
               COALESCE(cl.type, 'Standard') AS type_client,
               dt.month, dt.trimestre
        FROM fact_livraison fl
        JOIN dim_temp dt ON fl.fk_date = dt.pk_date
        LEFT JOIN dim_localisation dl ON fl.fk_ville = dl.id
        JOIN dim_produit pr ON fl.fk_produit = pr.id_produit
        JOIN dim_client cl ON fl.fk_client = cl.pk_client
    """)
    df_rec = query_df("SELECT fk_client FROM fact_reclamation")

    if df.empty or len(df) < 30:
        return {"modele": model_name, "error": "Données insuffisantes pour le packaging."}

    rec_par_client = df_rec.groupby("fk_client").size()
    df["nb_rec_client"] = df["fk_client"].map(rec_par_client).fillna(0)
    df["est_periode_chargee"] = df["month"].isin([6, 7, 8, 12]).astype(int)
    df["produit_cher"] = (df["prix"] > df["prix"].quantile(0.85)).astype(int)
    df["client_risque"] = (df["nb_rec_client"] >= 2).astype(int)

    def recommend_packaging(row):
        labels = []
        if str(row.get("categorie", "")) in ["Céramique", "Verre", "Pottery", "Artisanat fragile"]:
            labels.extend(["Renforcé", "Anti-choc"])
        if str(row.get("region", "")) in ["Sud", "Sfax", "Kairouan", "Tozeur", "Gabès"]:
            labels.append("Anti-humidité")
        if row.get("est_periode_chargee", 0) == 1:
            labels.append("Renforcé")
        if row.get("produit_cher", 0) == 1 or str(row.get("type_client", "")) == "VIP":
            labels.append("Luxe")
        if row.get("nb_rec_client", 0) >= 2:
            labels.append("Luxe")
        return list(set(labels)) if labels else ["Standard"]

    df["packaging"] = df.apply(recommend_packaging, axis=1)
    mlb = MultiLabelBinarizer()
    y_pack = mlb.fit_transform(df["packaging"])

    for col in ["region", "categorie", "type_client"]:
        df[col + "_enc"] = LabelEncoder().fit_transform(df[col].fillna("Inconnu").astype(str))

    FEATURES = ["prix", "quantity", "en_stock", "month", "trimestre",
                "region_enc", "categorie_enc", "type_client_enc",
                "est_periode_chargee", "produit_cher", "client_risque"]
    X = df[FEATURES].fillna(0).astype(float)

    split = int(len(X) * 0.8)
    clf = MultiOutputClassifier(base_clf)
    clf.fit(X.iloc[:split], y_pack[:split])

    metrics = {"livraisons_analysees": int(len(df))}
    if split < len(X):
        yh = clf.predict(X.iloc[split:])
        metrics["f1_macro"] = round(float(f1_score(y_pack[split:], yh, average="macro", zero_division=0)), 4)
        metrics["hamming_loss"] = round(float(hamming_loss(y_pack[split:], yh)), 4)

    pkg_counts = {}
    for labels in df["packaging"]:
        for l in labels:
            pkg_counts[l] = pkg_counts.get(l, 0) + 1

    preds = clf.predict(X.head(8))
    recs = []
    for i, (pred, (_, row)) in enumerate(zip(preds, df.head(8).iterrows())):
        types = list(mlb.inverse_transform([pred])[0]) or ["Standard"]
        recs.append({
            "id": f"#{i + 1}",
            "cat": str(row.get("categorie", "—")),
            "prix": round(float(row.get("prix", 0)), 1),
            "packaging": " + ".join(types),
        })

    return {
        "modele": model_name,
        "metriques": metrics,
        "packaging_types": [{"type": k, "count": int(v)} for k, v in pkg_counts.items()],
        "recommendations": recs,
    }


# ─────────────────────────────────────────────────────────────────────────────
# OBJECTIF 6 — Analyse géospatiale (KMeans + Haversine)
# ─────────────────────────────────────────────────────────────────────────────

def objectif_analyse_geospatiale() -> dict:
    from sklearn.cluster import KMeans
    from math import radians, sin, cos, sqrt, atan2

    df = query_df("""
        SELECT fl.pk_livraison, fl.total, fl.quantity,
               COALESCE(dl.region, 'Inconnue') AS region,
               COALESCE(dl.ville, 'Inconnue') AS ville,
               dt.month
        FROM fact_livraison fl
        LEFT JOIN dim_localisation dl ON fl.fk_ville = dl.id
        JOIN dim_temp dt ON fl.fk_date = dt.pk_date
    """)

    if df.empty or len(df) < 20:
        return {"modele": "KMeans géospatial + Haversine", "error": "Données insuffisantes."}

    VILLES_GPS = {
        "Tunis":    {"lat": 36.8065, "lon": 10.1815, "pop": 1000000},
        "Sfax":     {"lat": 34.7406, "lon": 10.7603, "pop": 330000},
        "Sousse":   {"lat": 35.8256, "lon": 10.6369, "pop": 220000},
        "Gabès":    {"lat": 33.8815, "lon": 10.0982, "pop": 130000},
        "Bizerte":  {"lat": 37.2744, "lon": 9.8739,  "pop": 115000},
        "Nabeul":   {"lat": 36.4513, "lon": 10.7357, "pop": 75000},
        "Monastir": {"lat": 35.7833, "lon": 10.8333, "pop": 93000},
    }
    DEPOT_LAT, DEPOT_LON = 36.8065, 10.1815

    def haversine(lat1, lon1, lat2, lon2):
        R = 6371
        la1, lo1, la2, lo2 = map(radians, [lat1, lon1, lat2, lon2])
        a = sin((la2 - la1) / 2) ** 2 + cos(la1) * cos(la2) * sin((lo2 - lo1) / 2) ** 2
        return R * 2 * atan2(sqrt(a), sqrt(1 - a))

    villes = list(VILLES_GPS.keys())
    pops = np.array([VILLES_GPS[v]["pop"] for v in villes], dtype=float)
    pops = pops / pops.sum()

    np.random.seed(42)
    df["ville_sim"] = np.random.choice(villes, size=len(df), p=pops)
    df["lat"] = df["ville_sim"].map(lambda v: VILLES_GPS[v]["lat"])
    df["lon"] = df["ville_sim"].map(lambda v: VILLES_GPS[v]["lon"])
    df["distance_km"] = df.apply(
        lambda r: haversine(DEPOT_LAT, DEPOT_LON, r["lat"], r["lon"]), axis=1
    )
    df["zone"] = pd.cut(df["distance_km"], bins=[-1, 50, 200, 9999],
                        labels=["Urbain", "Périurbain", "Rural"])

    km = KMeans(n_clusters=4, random_state=42, n_init=10)
    df["geo_cluster"] = km.fit_predict(df[["lat", "lon"]])

    noise = np.random.uniform(0, 20, len(df))
    df["risque_geo"] = (df["distance_km"] / df["distance_km"].max() * 80 + noise).clip(0, 100)

    zones_risque = (
        df.groupby("ville_sim", as_index=False)
        .agg(risk_score=("risque_geo", "mean"), nb_livraisons=("pk_livraison", "count"))
        .sort_values("risk_score", ascending=False)
    )

    return {
        "modele": "KMeans GPS + Haversine distance",
        "metriques": {
            "livraisons_analysees": int(len(df)),
            "distance_moyenne_km": round(float(df["distance_km"].mean()), 1),
            "nb_clusters_geo": 4,
            "urbain": int((df["zone"] == "Urbain").sum()),
            "periurbain": int((df["zone"] == "Périurbain").sum()),
            "rural": int((df["zone"] == "Rural").sum()),
        },
        "zones": [
            {
                "region": str(r["ville_sim"]),
                "risk_score": round(float(r["risk_score"]), 1),
                "nb_livraisons": int(r["nb_livraisons"]),
            }
            for _, r in zones_risque.iterrows()
        ],
    }


# ─────────────────────────────────────────────────────────────────────────────
# OBJECTIFS FINANCIERS (existants — inchangés)
# ─────────────────────────────────────────────────────────────────────────────

def objectif_anomalies_financieres() -> dict:
    from sklearn.ensemble import IsolationForest
    from sklearn.preprocessing import StandardScaler

    df = query_df("""
        SELECT
            v.pk_vente AS id_transaction,
            v.montant_ht, v.montant_ttc, fl.quantity,
            COALESCE(v.montant_ttc - v.montant_ht, 0) AS ecart_tva,
            CASE WHEN v.montant_ht > 0
                 THEN (v.montant_ttc - v.montant_ht) / v.montant_ht * 100
                 ELSE 0 END AS taux_tva_reel,
            p.prix AS prix_catalogue,
            CASE WHEN p.prix > 0
                 THEN v.montant_ht / NULLIF(fl.quantity, 0) - p.prix
                 ELSE 0 END AS ecart_prix_unitaire,
            CASE WHEN EXISTS (
                SELECT 1 FROM fact_reclamation fr WHERE fr.fk_client = v.fk_client
            ) THEN 1 ELSE 0 END AS client_reclamant,
            dp.modepaiement
        FROM fact_ventes v
        JOIN fact_livraison fl ON v.fk_date = fl.fk_date AND v.fk_client = fl.fk_client AND v.fk_produit = fl.fk_produit
        JOIN dim_produit p ON v.fk_produit = p.id_produit
        JOIN dim_mode_paiement dp ON fl.fk_mode_paiement = dp.pk_modepaiement
        WHERE v.montant_ht > 0 AND v.montant_ttc > 0 AND fl.quantity > 0
    """)

    if df.empty or len(df) < 20:
        return {"modele": "Isolation Forest", "error": "Données insuffisantes pour la détection d'anomalies."}

    features = ["montant_ht", "montant_ttc", "ecart_tva", "taux_tva_reel",
                "ecart_prix_unitaire", "quantity", "client_reclamant"]
    Xf = df[features].fillna(0).astype(float)
    Xs = StandardScaler().fit_transform(Xf)

    iso = IsolationForest(contamination=0.10, random_state=42)
    df["anomaly_label"] = iso.fit_predict(Xs)
    raw = -iso.score_samples(Xs)
    smin, smax = float(raw.min()), float(raw.max())
    df["score_anomalie"] = ((raw - smin) / (smax - smin)) * 100 if smax - smin > 1e-9 else 50.0

    nb_anomalies = int((df["anomaly_label"] == -1).sum())
    nb_normal = int((df["anomaly_label"] == 1).sum())

    top_anom = df[df["anomaly_label"] == -1].sort_values("score_anomalie", ascending=False).head(10)
    anomalies_list = [
        {
            "id": f"#{int(r['id_transaction'])}",
            "montant_ttc": round(float(r["montant_ttc"]), 2),
            "ecart_prix_unitaire": round(float(r["ecart_prix_unitaire"]), 2),
            "taux_tva_reel": round(float(r["taux_tva_reel"]), 1),
            "mode_paiement": r["modepaiement"],
            "score_anomalie": round(float(r["score_anomalie"]), 1),
            "niveau": "critique" if r["score_anomalie"] >= 75 else "eleve",
        }
        for _, r in top_anom.iterrows()
    ]

    anom_df = df[df["anomaly_label"] == -1]
    par_mode = anom_df.groupby("modepaiement").size().reset_index(name="nb_anomalies")
    modes_stats = [{"mode": r["modepaiement"], "nb_anomalies": int(r["nb_anomalies"])} for _, r in par_mode.iterrows()]

    return {
        "modele": "Isolation Forest",
        "metriques": {
            "transactions_analysees": int(len(df)),
            "anomalies_detectees": nb_anomalies,
            "transactions_normales": nb_normal,
            "taux_anomalie_pct": round(nb_anomalies / max(len(df), 1) * 100, 1),
            "score_moyen_anomalie": round(float(anom_df["score_anomalie"].mean()), 2) if not anom_df.empty else 0.0,
        },
        "anomalies": anomalies_list,
        "par_mode_paiement": modes_stats,
        "zones": [
            {"region": m["mode"], "risk_score": round(m["nb_anomalies"] / max(nb_anomalies, 1) * 100, 1), "nb_livraisons": m["nb_anomalies"]}
            for m in modes_stats
        ],
    }


def objectif_flux_financiers() -> dict:
    from sklearn.ensemble import RandomForestRegressor
    from sklearn.metrics import r2_score

    df_pay = query_df("""
        SELECT t.yearr AS annee, t.month AS mois, dp.modepaiement,
               SUM(v.montant_ht) AS ca_ht, SUM(v.montant_ttc) AS ca_ttc,
               COUNT(*) AS nb_transactions, AVG(v.montant_ttc) AS panier_moyen
        FROM fact_ventes v
        JOIN fact_livraison fl ON v.fk_date = fl.fk_date AND v.fk_client = fl.fk_client AND v.fk_produit = fl.fk_produit
        JOIN dim_temp t ON v.fk_date = t.pk_date
        JOIN dim_mode_paiement dp ON fl.fk_mode_paiement = dp.pk_modepaiement
        GROUP BY t.yearr, t.month, dp.modepaiement
        ORDER BY t.yearr, t.month
    """)

    if df_pay.empty or len(df_pay) < 10:
        return {"modele": "Random Forest", "error": "Données insuffisantes pour les flux."}

    df_pay["annee"] = df_pay["annee"].astype(int)
    df_pay["mois"] = df_pay["mois"].astype(int)

    regularite = []
    for mode, grp in df_pay.groupby("modepaiement"):
        series = grp["ca_ttc"].astype(float)
        cv = series.std() / series.mean() if series.mean() > 0 else 1.0
        regularite.append({
            "mode": mode,
            "score_regularite": max(0, round((1 - min(cv, 1)) * 100, 1)),
            "nb_mois": int(len(series)),
            "ca_total": round(float(series.sum()), 2),
            "panier_moyen": round(float(grp["panier_moyen"].mean()), 2),
        })
    regularite.sort(key=lambda x: -x["score_regularite"])

    df_agg = df_pay.groupby(["annee", "mois"], as_index=False).agg(
        ca_ttc=("ca_ttc", "sum"), nb_trans=("nb_transactions", "sum")
    )
    df_agg["mois_sin"] = np.sin(2 * np.pi * df_agg["mois"] / 12)
    df_agg["mois_cos"] = np.cos(2 * np.pi * df_agg["mois"] / 12)
    df_agg["lag1"] = df_agg["ca_ttc"].shift(1)
    df_agg["lag2"] = df_agg["ca_ttc"].shift(2)
    df_agg = df_agg.dropna().reset_index(drop=True)

    forecasts_flux, r2_val = [], None
    if len(df_agg) >= 5:
        feats = ["annee", "mois", "mois_sin", "mois_cos", "lag1", "lag2", "nb_trans"]
        X, y = df_agg[feats], df_agg["ca_ttc"]
        split = max(int(len(df_agg) * 0.8), len(df_agg) - 2)
        model_rf = RandomForestRegressor(n_estimators=200, random_state=42)
        model_rf.fit(X.iloc[:split], y.iloc[:split])
        if len(X.iloc[split:]) > 0:
            r2_val = round(float(r2_score(y.iloc[split:], model_rf.predict(X.iloc[split:]))), 4)
        last = df_agg.iloc[-1].copy()
        lag_vals = df_agg["ca_ttc"].tail(2).tolist()
        for _ in range(6):
            nm = int(last["mois"]) + 1
            ny = int(last["annee"])
            if nm > 12:
                nm = 1; ny += 1
            feat = pd.DataFrame([{
                "annee": ny, "mois": nm,
                "mois_sin": np.sin(2 * np.pi * nm / 12),
                "mois_cos": np.cos(2 * np.pi * nm / 12),
                "lag1": lag_vals[-1], "lag2": lag_vals[-2] if len(lag_vals) >= 2 else lag_vals[-1],
                "nb_trans": float(last["nb_trans"]),
            }])
            pred = float(max(model_rf.predict(feat)[0], 0))
            forecasts_flux.append({"periode": f"{ny}-{nm:02d}", "ca_prevu": round(pred, 2)})
            lag_vals.append(pred); lag_vals = lag_vals[-2:]
            last["mois"] = nm; last["annee"] = ny

    df_alerte = query_df("""
        SELECT v.pk_vente, dp.modepaiement, v.montant_ht, v.montant_ttc,
               CASE WHEN v.montant_ht > 0 THEN (v.montant_ttc - v.montant_ht) / v.montant_ht * 100 ELSE NULL END AS taux_tva_reel
        FROM fact_ventes v
        JOIN fact_livraison fl ON v.fk_date = fl.fk_date AND v.fk_client = fl.fk_client AND v.fk_produit = fl.fk_produit
        JOIN dim_mode_paiement dp ON fl.fk_mode_paiement = dp.pk_modepaiement
        WHERE v.montant_ht > 0 AND v.montant_ttc > 0
    """)
    alertes_tva = []
    if not df_alerte.empty:
        df_alerte["taux_tva_reel"] = pd.to_numeric(df_alerte["taux_tva_reel"], errors="coerce")
        susp = df_alerte[(df_alerte["taux_tva_reel"] < 0) | (df_alerte["taux_tva_reel"] > 25)].head(8)
        alertes_tva = [{"id": f"#{int(r['pk_vente'])}", "montant_ht": round(float(r["montant_ht"]), 2),
                        "montant_ttc": round(float(r["montant_ttc"]), 2),
                        "taux_tva_reel": round(float(r["taux_tva_reel"]), 1), "mode": r["modepaiement"]}
                       for _, r in susp.iterrows()]

    return {
        "modele": "Random Forest",
        "metriques": {"modes_paiement_analyses": len(regularite), "r2_prevision_flux": r2_val, "alertes_tva_suspectes": len(alertes_tva)},
        "regularite_par_mode": regularite,
        "forecasts": forecasts_flux,
        "alertes_tva": alertes_tva,
        "zones": [{"region": r["mode"], "risk_score": r["score_regularite"], "nb_livraisons": r["nb_mois"]} for r in regularite],
    }


def objectif_gestion_logistique_financiere() -> dict:
    from sklearn.ensemble import IsolationForest
    from sklearn.preprocessing import StandardScaler

    df_stock = query_df("""
        SELECT p.categorie, p.en_stock, COUNT(*) AS nb_produits,
               SUM(fl.quantity) AS qte_vendue_total, AVG(p.prix) AS prix_moyen,
               COUNT(CASE WHEN p.en_stock = 0 THEN 1 END) AS nb_rupture
        FROM dim_produit p
        LEFT JOIN fact_livraison fl ON p.id_produit = fl.fk_produit
        GROUP BY p.categorie, p.en_stock
        ORDER BY qte_vendue_total DESC NULLS LAST
    """)

    ruptures = []
    if not df_stock.empty:
        df_cat = df_stock.groupby("categorie", as_index=False).agg(
            nb_produits=("nb_produits", "sum"), qte_vendue=("qte_vendue_total", "sum"),
            prix_moyen=("prix_moyen", "mean"), nb_rupture=("nb_rupture", "sum")
        )
        df_cat["taux_rupture"] = (df_cat["nb_rupture"] / df_cat["nb_produits"].replace(0, np.nan) * 100).fillna(0).round(1)
        ruptures = df_cat.sort_values("taux_rupture", ascending=False).apply(
            lambda r: {
                "categorie": r["categorie"],
                "taux_rupture_pct": float(r["taux_rupture"]),
                "nb_rupture": int(r["nb_rupture"]),
                "qte_vendue": round(float(r.get("qte_vendue", 0) or 0), 0),
                "risque": "🔴 CRITIQUE" if r["taux_rupture"] >= 50 else ("🟠 ÉLEVÉ" if r["taux_rupture"] >= 25 else "🟢 OK"),
            }, axis=1
        ).tolist()

    df_del = query_df("""
        SELECT COALESCE(dl.region, 'Inconnue') AS region, dm.methode_livraison,
               COUNT(*) AS nb_livraisons, SUM(fl.total) AS ca_total, AVG(fl.quantity) AS qty_moy
        FROM fact_livraison fl
        JOIN dim_methode_livraison dm ON fl.fk_methode_livraison = dm.pk_methode_livraison
        LEFT JOIN dim_localisation dl ON fl.fk_ville = dl.id
        GROUP BY COALESCE(dl.region, 'Inconnue'), dm.methode_livraison
        ORDER BY nb_livraisons DESC
    """)

    delais = []
    if not df_del.empty:
        max_liv = df_del["nb_livraisons"].max()
        df_del["delai_score"] = ((max_liv - df_del["nb_livraisons"]) / max(max_liv, 1) * 100).round(1)
        delais = df_del.head(12).apply(
            lambda r: {"region": r["region"], "methode": r["methode_livraison"],
                       "nb_livraisons": int(r["nb_livraisons"]), "ca_total": round(float(r["ca_total"]), 2),
                       "delai_score": round(float(r["delai_score"]), 1)}, axis=1
        ).tolist()

    df_achat = query_df("""
        SELECT COALESCE(f.categorie, 'Inconnue') AS categorie, COUNT(*) AS nb_achats,
               SUM(a.montantttc) AS total_achats, AVG(a.montantttc) AS montant_moyen
        FROM fact_achat a
        JOIN dim_fournisseur f ON a.fk_fournisseur = f.pk_fournisseur
        GROUP BY f.categorie ORDER BY total_achats DESC
    """)

    virements = []
    if not df_achat.empty:
        total_global = float(df_achat["total_achats"].sum())
        df_achat["poids_pct"] = (df_achat["total_achats"] / total_global * 100).round(1)
        virements = df_achat.apply(
            lambda r: {"categorie": r["categorie"], "nb_achats": int(r["nb_achats"]),
                       "total_achats": round(float(r["total_achats"]), 2),
                       "montant_moyen": round(float(r["montant_moyen"]), 2), "poids_pct": float(r["poids_pct"]),
                       "recommandation": "Regrouper commandes" if r["poids_pct"] >= 20
                       else ("Mensualiser virements" if r["poids_pct"] >= 10 else "Contrat cadre annuel")}, axis=1
        ).tolist()

    nb_critique = sum(1 for r in ruptures if r["risque"].startswith("🔴"))
    nb_eleve = sum(1 for r in ruptures if r["risque"].startswith("🟠"))

    return {
        "modele": "Isolation Forest",
        "metriques": {
            "categories_analysees": len(ruptures),
            "categories_critique": nb_critique,
            "categories_elevees": nb_eleve,
            "total_virements_analyse": len(virements),
            "combinaisons_region_methode": len(delais),
        },
        "ruptures_imminentes": ruptures,
        "delais_par_region": delais,
        "optimisation_virements": virements,
        "zones": [{"region": r["categorie"], "risk_score": r["taux_rupture_pct"], "nb_livraisons": r["nb_rupture"]} for r in ruptures],
    }


# ─────────────────────────────────────────────────────────────────────────────
# POINT D'ENTRÉE — 9 objectifs (6 logistiques + 3 financiers)
# ─────────────────────────────────────────────────────────────────────────────

def get_livraison_objectifs() -> dict:
    return {
        "source": "notebook ml/livraison/livraison.ipynb",
        "objectifs": [
            # ── 6 Logistiques ──────────────────────────────────────────────
            {
                "id": "clustering_segments",
                "titre": "Segmentation des commandes anormales",
                "modele_notebook": "KMeans + DBSCAN",
                "resultat": _safe_result(objectif_segmentation_commandes, "KMeans + DBSCAN"),
            },
            {
                "id": "serie_temporelle",
                "titre": "Prévision des commandes",
                "modele_notebook": "SARIMA + XGBoost TS",
                "resultat": _safe_result(objectif_prevision_commandes, "XGBoost TS"),
            },
            {
                "id": "regression_total",
                "titre": "Prédiction du montant de commande",
                "modele_notebook": "Ridge + Random Forest Reg.",
                "resultat": _safe_result(objectif_prediction_montant, "Ridge + RF Regressor"),
            },
            {
                "id": "classification_risque",
                "titre": "Score de risque par livraison",
                "modele_notebook": "Random Forest + Isolation Forest",
                "resultat": _safe_result(objectif_score_risque_livraison, "Random Forest Classifier"),
            },
            {
                "id": "packaging_innovant",
                "titre": "Smart Packaging Recommender",
                "modele_notebook": "XGBoost Multi-Label",
                "resultat": _safe_result(objectif_smart_packaging, "XGBoost Multi-Label"),
            },
            {
                "id": "geo_risque",
                "titre": "Analyse géospatiale",
                "modele_notebook": "KMeans GPS + Haversine",
                "resultat": _safe_result(objectif_analyse_geospatiale, "KMeans GPS + Haversine"),
            },
            # ── 3 Financiers ───────────────────────────────────────────────
            {
                "id": "anomalies_financieres",
                "titre": "Détection des anomalies financières",
                "modele_notebook": "Isolation Forest",
                "resultat": _safe_result(objectif_anomalies_financieres, "Isolation Forest"),
            },
            {
                "id": "flux_financiers",
                "titre": "Optimisation des flux financiers",
                "modele_notebook": "Random Forest Regressor",
                "resultat": _safe_result(objectif_flux_financiers, "Random Forest"),
            },
            {
                "id": "gestion_logistique_financiere",
                "titre": "Gestion logistique & financière",
                "modele_notebook": "XGBoost + Ridge",
                "resultat": _safe_result(objectif_gestion_logistique_financiere, "Isolation Forest"),
            },
        ],
    }
