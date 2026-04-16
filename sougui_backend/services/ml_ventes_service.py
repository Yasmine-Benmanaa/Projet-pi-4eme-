"""
services/ml_ventes_service.py
==============================
Calendrier promotionnel KMeans (CSV du notebook)

Meilleur modèle retenu :
  - Clustering     : KMeans    (meilleur Silhouette score parmi KMeans, Agglomerative)
"""

import os, warnings
import pandas as pd
from config.database import query_df

warnings.filterwarnings("ignore")

# ── Chemins vers les artefacts du notebook ────────────────────────────────────
_HERE      = os.path.dirname(os.path.abspath(__file__))
_NB_DIR    = os.path.join(_HERE, "..", "..", "notebook ml", "ventes")
_CALENDRIER = os.path.join(_NB_DIR, "calendrier_promotionnel.csv")


# ─────────────────────────────────────────────────────────────────────────────
# CALENDRIER PROMOTIONNEL — KMeans (CSV du notebook)
# ─────────────────────────────────────────────────────────────────────────────

_MOIS_NOMS = {
    1: "Janvier", 2: "Février", 3: "Mars", 4: "Avril",
    5: "Mai", 6: "Juin", 7: "Juillet", 8: "Août",
    9: "Septembre", 10: "Octobre", 11: "Novembre", 12: "Décembre",
}

_SAISON_INFO = {
    "🔥 Haute Saison":       {"couleur": "#E53E3E", "recommandation": "Maximisez les stocks et les prix. Période de forte demande."},
    "🎉 Événement Spécial":  {"couleur": "#D69E2E", "recommandation": "Lancez des promotions ciblées (Ramadan, Aïd, fêtes)."},
    "📅 Saison Normale":     {"couleur": "#3182CE", "recommandation": "Maintenez les opérations standard. Surveillez les tendances."},
    "🧊 Basse Saison":       {"couleur": "#718096", "recommandation": "Réduisez les stocks, planifiez les réapprovisionnements."},
    "Cluster 2":             {"couleur": "#9F7AEA", "recommandation": "Période de transition — suivez les indicateurs hebdomadaires."},
}

# ── Événements islamiques importants à calculer (mois Hijri, jour Hijri, nom) ─
_ISLAMIC_EVENTS = [
    (1,  1,  "🌙 Nouvel An Hijri",       "#6B46C1"),
    (3, 12, "🕌 Mawlid Ennabawi",       "#2B6CB0"),
    (9, 1,  "☪️ Début Ramadan",         "#D69E2E"),
    (10, 1, "🎉 Aïd al-Fitr",           "#E53E3E"),
    (12, 10, "🐑 Aïd al-Adha",           "#38A169"),
]


def _build_hijri_events(greg_years: list) -> dict:
    """
    Retourne un dict {(greg_year, greg_month): [liste d'événements islamiques]}
    pour toutes les années grégoriennes présentes dans la DB.
    """
    try:
        import hijri_converter
    except ImportError:
        return {}

    events = {}
    for year in greg_years:
        for him, hid, label, color in _ISLAMIC_EVENTS:
            try:
                hijri_date = hijri_converter.Hijri(him, hid, year)
                greg = hijri_date.to_gregorian()
                key = (greg.year, greg.month)
                if key not in events:
                    events[key] = []
                events[key].append({
                    "label": label,
                    "greg_date": f"{greg.day}/{greg.month}",
                    "hijri_date": f"{him}/{hid}",
                    "color": color,
                })
            except Exception:
                pass
    return events
_CALENDRIER = os.path.join(_NB_DIR, "calendrier_promotionnel.csv")


# ─────────────────────────────────────────────────────────────────────────────
# 1. SCORE DE RISQUE RUPTURE — Isolation Forest (live depuis la DB)
# ─────────────────────────────────────────────────────────────────────────────

def get_rupture_alertes(live: bool = False) -> list:
    """
    Retourne les scores de risque de rupture par produit.
    - live=False : lit alertes_rupture.csv (résultats du notebook, rapide)
    - live=True  : ré-exécute l'Isolation Forest sur les données fraîches de la DB
    """
    if not live:
        return _alertes_from_csv()
    return _alertes_live()


def _alertes_from_csv() -> list:
    """Charge les alertes pré-calculées depuis le CSV du notebook."""
    df = pd.read_csv(_ALERTES)
    df["score_risque"] = df["score_risque"].round(1)
    df = df.sort_values("score_risque", ascending=False).reset_index(drop=True)
    return df.to_dict(orient="records")


def _alertes_live() -> list:
    """
    Re-calcule le score de risque via Isolation Forest sur les données actuelles.
    Features : ca_total, nb_ventes, stock_moyen, prix_moyen, rating_moyen, nb_rec
    (identiques au notebook, Section Avancé Cell 50)
    """
    df = query_df("""
        SELECT
            p.id_produit    AS fk_produit,
            p.nom           AS produit_nom,
            p.categorie,
            SUM(v.montant_ht)                    AS ca_total,
            COUNT(v.pk_vente)                    AS nb_ventes,
            AVG(CASE WHEN p.en_stock THEN 1 ELSE 0 END) AS stock_moyen,
            AVG(p.prix)                          AS prix_moyen,
            AVG(p.rating)                        AS rating_moyen,
            COALESCE(MAX(r.nb_rec), 0)           AS nb_rec
        FROM dim_produit p
        LEFT JOIN fact_ventes v    ON p.id_produit = v.fk_produit
        LEFT JOIN (
            SELECT fk_produit, COUNT(*) AS nb_rec
            FROM fact_reclamation
            GROUP BY fk_produit
        ) r ON p.id_produit = r.fk_produit
        GROUP BY p.id_produit, p.nom, p.categorie
    """)

    if df.empty:
        return []

    FEAT_ISO = ["ca_total", "nb_ventes", "stock_moyen", "prix_moyen", "rating_moyen", "nb_rec"]
    df[FEAT_ISO] = df[FEAT_ISO].fillna(0)

    scaler = StandardScaler()
    X_sc   = scaler.fit_transform(df[FEAT_ISO])

    iso = IsolationForest(n_estimators=100, contamination=0.15, random_state=42)
    iso.fit(X_sc)
    df["iso_score"] = iso.decision_function(X_sc)

    mm = MinMaxScaler()
    df["score_risque"] = (100 - mm.fit_transform(-df[["iso_score"]]) * 100).clip(0, 100).round(1)

    def _label(score):
        if score >= 70: return "🔴 CRITIQUE"
        if score >= 40: return "🟡 MODÉRÉ"
        return "🟢 OK"

    df["alerte"] = df["score_risque"].apply(_label)
    out = df[["produit_nom", "categorie", "score_risque", "alerte"]].sort_values(
        "score_risque", ascending=False
    )
    return out.to_dict(orient="records")


# ─────────────────────────────────────────────────────────────────────────────
# 2. CLASSIFICATION RUPTURE — XGBoost (live depuis la DB)
# ─────────────────────────────────────────────────────────────────────────────

def get_rupture_classify() -> list:
    """
    Charge le modèle XGBoost sauvé (best_clf_model.pkl) et prédit la probabilité
    de rupture de stock pour chaque produit en reconstituant les features du notebook.
    Retourne les produits triés par probabilité décroissante.
    """
    if not os.path.exists(_CLF_PATH):
        raise FileNotFoundError(f"Modèle introuvable : {_CLF_PATH}")

    with open(_CLF_PATH, "rb") as f:
        clf = pickle.load(f)

    df = query_df("""
        SELECT
            v.pk_vente,
            p.nom           AS produit_nom,
            p.categorie,
            p.prix,
            p.en_stock,
            p.rating,
            v.montant_ht,
            COALESCE(r_p.nb_rec, 0)  AS nb_rec_produit,
            COALESCE(r_c.nb_rec, 0)  AS nb_rec_client,
            t.month,
            t.week,
            t.trimestre,
            t.semestre,
            CASE WHEN EXTRACT(DOW FROM t.date) IN (0,6) THEN 1 ELSE 0 END AS est_weekend,
            CASE WHEN t.month IN (7,8,12) THEN 1 ELSE 0 END               AS est_haute_saison,
            CASE WHEN t.month IN (3,4) THEN 1 ELSE 0 END                  AS est_ramadan,
            CASE WHEN p.interne_externe = 'interne' THEN 1 ELSE 0 END     AS est_interne,
            p.interne_externe,
            c.type           AS type_client
        FROM fact_ventes v
        JOIN dim_produit  p ON v.fk_produit = p.id_produit
        JOIN dim_temp     t ON v.fk_date    = t.pk_date
        JOIN dim_client   c ON v.fk_client  = c.pk_client
        LEFT JOIN (SELECT fk_produit, COUNT(*) AS nb_rec FROM fact_reclamation GROUP BY fk_produit) r_p
               ON p.id_produit = r_p.fk_produit
        LEFT JOIN (SELECT fk_client,  COUNT(*) AS nb_rec FROM fact_reclamation GROUP BY fk_client)  r_c
               ON c.pk_client  = r_c.fk_client
    """)

    if df.empty:
        return []

    # Feature engineering identique au notebook (Section A.3 + A.4)
    prix_q75  = df["prix"].quantile(0.75)
    stock_q25 = df["en_stock"].quantile(0.25) if df["en_stock"].dtype != bool else 0.5

    df["produit_cher"] = (df["prix"] > prix_q75).astype(int)
    df["stock_faible"] = (df["en_stock"].astype(float) < stock_q25).astype(int)

    # CA et nb ventes par produit par mois
    grp = df.groupby(["produit_nom", "month"]).agg(
        ca_mois_produit=("montant_ht", "sum"),
        nb_ventes_mois=("pk_vente", "count"),
    ).reset_index()
    df = df.merge(grp, on=["produit_nom", "month"], how="left")

    # Label encoding (alphabetical — identique à sklearn LabelEncoder)
    le = LabelEncoder()
    for col in ["categorie", "type_client", "interne_externe"]:
        if col in df.columns:
            df[col + "_enc"] = le.fit_transform(df[col].astype(str))

    # TOP 12 features sélectionnées dans le notebook (Section A.5 — RandomForest importance)
    # Ordre identique à l'entraînement : importances.head(12).index
    TOP_FEATURES = [
        "montant_ht", "est_haute_saison", "semestre", "trimestre",
        "week", "month", "ca_mois_produit", "categorie_enc",
        "prix", "en_stock", "produit_cher", "nb_rec_client",
    ]
    TOP_FEATURES = [f for f in TOP_FEATURES if f in df.columns]
    X = df[TOP_FEATURES].fillna(0).apply(pd.to_numeric, errors="coerce").fillna(0).astype(float)

    df["rupture_prob"]  = clf.predict_proba(X)[:, 1].round(3)
    df["rupture_risque"] = (df["rupture_prob"] >= 0.5).astype(int)

    # Agrégation par produit : prob. moyenne + % transactions à risque
    result = (
        df.groupby(["produit_nom", "categorie"])
        .agg(
            prob_rupture=("rupture_prob", "mean"),
            pct_transactions_risque=("rupture_risque", "mean"),
        )
        .reset_index()
    )
    result["prob_rupture"] = result["prob_rupture"].round(3)
    result["pct_transactions_risque"] = (result["pct_transactions_risque"] * 100).round(1)

    def _label(p):
        if p >= 0.7: return "🔴 CRITIQUE"
        if p >= 0.4: return "🟡 MODÉRÉ"
        return "🟢 OK"

    result["alerte"] = result["prob_rupture"].apply(_label)
    result = result.sort_values("prob_rupture", ascending=False)
    return result.to_dict(orient="records")


# ─────────────────────────────────────────────────────────────────────────────
# 3. CALENDRIER PROMOTIONNEL — KMeans (CSV du notebook)
# ─────────────────────────────────────────────────────────────────────────────

_MOIS_NOMS = {
    1: "Janvier", 2: "Février", 3: "Mars", 4: "Avril",
    5: "Mai", 6: "Juin", 7: "Juillet", 8: "Août",
    9: "Septembre", 10: "Octobre", 11: "Novembre", 12: "Décembre",
}

_SAISON_INFO = {
    "🔥 Haute Saison":       {"couleur": "#E53E3E", "recommandation": "Maximisez les stocks et les prix. Période de forte demande."},
    "🎉 Événement Spécial":  {"couleur": "#D69E2E", "recommandation": "Lancez des promotions ciblées (Ramadan, Aïd, fêtes)."},
    "📅 Saison Normale":     {"couleur": "#3182CE", "recommandation": "Maintenez les opérations standard. Surveillez les tendances."},
    "🧊 Basse Saison":       {"couleur": "#718096", "recommandation": "Réduisez les stocks, planifiez les réapprovisionnements."},
    "Cluster 2":             {"couleur": "#9F7AEA", "recommandation": "Période de transition — suivez les indicateurs hebdomadaires."},
}

# ── Événements islamiques importants à calculer (mois Hijri, jour Hijri, nom) ─
_ISLAMIC_EVENTS = [
    (1,  1,  "🌙 Nouvel An Hijri",       "#6B46C1"),
    (3,  12, "🕌 Mawlid Ennabawi",       "#2B6CB0"),
    (9,  1,  "☪️ Début Ramadan",         "#D69E2E"),
    (10, 1,  "🎉 Aïd al-Fitr",           "#E53E3E"),
    (12, 10, "🐑 Aïd al-Adha",           "#38A169"),
]


def _build_hijri_events(greg_years: list) -> dict:
    """
    Retourne un dict {(greg_year, greg_month): [liste d'événements islamiques]}
    pour toutes les années grégoriennes présentes dans la DB.
    """
    try:
        from hijridate import Hijri
    except ImportError:
        try:
            from hijri_converter import Hijri
        except ImportError:
            return {}

    events: dict = {}

    # Couvrir les années hijries qui chevauchent les années grégoriennes demandées
    # Une année hijrie ≈ 354 jours → 2 années hijries peuvent couvrir 1 année grégorienne
    min_g = min(greg_years)
    max_g = max(greg_years)

    # Conversion approximative : année grégorienne → fourchette années hijries
    hijri_start = int((min_g - 622) * (33 / 32)) - 1
    hijri_end   = int((max_g - 622) * (33 / 32)) + 2

    for hy in range(max(hijri_start, 1318), hijri_end + 1):
        for h_month, h_day, label, color in _ISLAMIC_EVENTS:
            try:
                g = Hijri(hy, h_month, h_day).to_gregorian()
                gy, gm = g.year, g.month
                if gy in greg_years:
                    key = (gy, gm)
                    events.setdefault(key, [])
                    # Ajouter le détail hijri (date et année H)
                    events[key].append({
                        "label":      label,
                        "color":      color,
                        "hijri_date": f"{h_day:02d}/{h_month:02d}/{hy}H",
                        "greg_date":  str(g),
                    })
            except Exception:
                continue

    return events


def get_calendrier_promo() -> dict:
    """
    Charge le calendrier promotionnel (résultat KMeans du notebook).
    Enrichit chaque mois avec le nom, la couleur, la recommandation stratégique
    et les fêtes islamiques tombant dans ce mois (calendrier Hijri).
    """
    df = pd.read_csv(_CALENDRIER)
    df["mois_nom"] = df["month"].map(_MOIS_NOMS)
    df["periode"]  = df["year"].astype(str) + "-" + df["month"].astype(str).str.zfill(2)
    df["ca_ht"]    = df["ca_ht"].round(2)

    greg_years  = sorted(df["year"].unique().tolist())
    hijri_events = _build_hijri_events(greg_years)

    def _enrich(row):
        info = _SAISON_INFO.get(row["saison_label"], {"couleur": "#4A5568", "recommandation": "Analyser les données."})
        key  = (int(row["year"]), int(row["month"]))
        return {
            "periode":          row["periode"],
            "year":             int(row["year"]),
            "month":            int(row["month"]),
            "mois_nom":         row["mois_nom"],
            "saison_label":     row["saison_label"],
            "ca_ht":            row["ca_ht"],
            "couleur":          info["couleur"],
            "recommandation":   info["recommandation"],
            "fetes_islamiques": hijri_events.get(key, []),
        }

    mois_list = [_enrich(row) for _, row in df.iterrows()]

    # Résumé par saison
    resume = (
        df.groupby("saison_label")
        .agg(nb_mois=("month", "count"), ca_moyen=("ca_ht", "mean"))
        .reset_index()
    )
    resume["ca_moyen"] = resume["ca_moyen"].round(2)

    # Légende des événements islamiques
    legende_hijri = [
        {"label": label, "color": color}
        for _, _, label, color in _ISLAMIC_EVENTS
    ]

    return {
        "mois":            mois_list,
        "resume_saisons":  resume.to_dict(orient="records"),
        "legende_hijri":   legende_hijri,
        "modele":          "KMeans",
        "source":          "Notebook Sougui_ML_Ventes_Final (3)",
    }
