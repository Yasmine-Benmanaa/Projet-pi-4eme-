"""
ml_ventes_service.py - Calendrier promotionnel KMeans
Inclut : événements grégoriens (44) + fêtes islamiques (hijri)
"""

import os
import warnings
import pandas as pd
from datetime import date

warnings.filterwarnings("ignore")

_HERE = os.path.dirname(os.path.abspath(__file__))

# Cherche le CSV dans plusieurs endroits possibles selon la structure du projet
def _find_calendrier_csv():
    candidates = [
        # Chemin correct : services/ -> sougui_backend/ -> racine/ -> notebook ml/ventes/
        os.path.join(_HERE, "..", "..", "..", "notebook ml", "ventes", "calendrier_promotionnel.csv"),
        # Fallback : ../../notebook ml/ventes/
        os.path.join(_HERE, "..", "..", "notebook ml", "ventes", "calendrier_promotionnel.csv"),
        # Fallback : ../notebook ml/ventes/
        os.path.join(_HERE, "..", "notebook ml", "ventes", "calendrier_promotionnel.csv"),
        # Copie locale dans services/
        os.path.join(_HERE, "calendrier_promotionnel.csv"),
        # À la racine du backend
        os.path.join(_HERE, "..", "calendrier_promotionnel.csv"),
    ]
    for path in candidates:
        normalized = os.path.normpath(path)
        if os.path.isfile(normalized):
            return normalized
    return None

_CALENDRIER = _find_calendrier_csv()

_MOIS_NOMS = {
    1: "Janvier", 2: "Fevrier", 3: "Mars", 4: "Avril",
    5: "Mai", 6: "Juin", 7: "Juillet", 8: "Aout",
    9: "Septembre", 10: "Octobre", 11: "Novembre", 12: "Decembre",
}

_SAISON_INFO = {
    "Haute Saison":      {"couleur": "#E53E3E", "recommandation": "Maximisez les stocks et les prix."},
    "Evenement Special": {"couleur": "#D69E2E", "recommandation": "Lancez des promotions ciblees."},
    "Saison Normale":    {"couleur": "#3182CE", "recommandation": "Maintenez les operations standard."},
    "Basse Saison":      {"couleur": "#718096", "recommandation": "Reduisez les stocks."},
    "Cluster 2":         {"couleur": "#9F7AEA", "recommandation": "Periode de transition."},
}

_ISLAMIC_EVENTS = [
    (1,  1,  "Nouvel An Hijri",  "#6B46C1", "modere"),
    (3,  12, "Mawlid Ennabawi",  "#2B6CB0", "modere"),
    (9,  1,  "Debut Ramadan",    "#D69E2E", "fort"),
    (10, 1,  "Aid al-Fitr",      "#E53E3E", "fort"),
    (12, 10, "Aid al-Adha",      "#38A169", "fort"),
]

# Structure: (mois, jour, label, couleur, impact, recommandation)
_GREGORIAN_EVENTS = [
    (1,  1,  "Nouvel An",             "#3182CE", "fort",   "Promotions debut annee — pic de frequentation."),
    (2,  14, "Saint-Valentin",        "#E91E8C", "modere", "Promotions cadeaux couples — opportunite merchandising."),
    (3,  8,  "Fete des Femmes",       "#9C27B0", "modere", "Promotions dediees — communication inclusive."),
    (3,  20, "Independance Tunisie",   "#1565C0", "modere", "Promotions patriotiques — visibilite nationale."),
    (5,  1,  "Fete du Travail",       "#E53E3E", "fort",   "Jour ferie — flux reduit, promotions flash."),
    (6,  1,  "Fete des Meres",        "#E91E8C", "modere", "Promotions cadeaux — forte demande emotionnelle."),
    (7,  25, "Fete Nationale TN",     "#38A169", "fort",   "Pic patriotique — promotions nationales."),
    (8,  13, "Fete de la Femme TN",   "#9C27B0", "modere", "Engagement communautaire — promotions locales."),
    (9,  1,  "Rentree Scolaire",      "#FF9800", "fort",   "Pic de demande fournitures/textile — maximiser stocks."),
    (10, 31, "Halloween",             "#FF5722", "faible", "Promotions deguisements/decoration — niche croissante."),
    (11, 24, "Black Friday",          "#1A1A2E", "fort",   "Soldes massives — maximiser visibilite et stocks."),
    (11, 27, "Cyber Monday",          "#0D47A1", "fort",   "Promotions e-commerce — trafic digital eleve."),
    (12, 25, "Noel",                  "#E53E3E", "fort",   "Pic cadeaux — promotions famille et festivites."),
    (12, 31, "Reveillon",             "#9F7AEA", "fort",   "Derniere chance soldes — promotions fin d'annee."),
]

_IMPACT_COLORS = {
    "fort":   "#E53E3E",
    "modere": "#D69E2E",
    "faible": "#718096",
}


def _build_gregorian_events(greg_years):
    events = {}
    for year in greg_years:
        for month, day, label, color, impact, recommandation in _GREGORIAN_EVENTS:
            try:
                d = date(year, month, day)
                key = (year, month)
                events.setdefault(key, [])
                events[key].append({
                    "label": label,
                    "color": color,
                    "impact": impact,
                    "impact_color": _IMPACT_COLORS.get(impact, "#718096"),
                    "date": str(d),
                    "recommandation": recommandation,
                })
            except ValueError:
                continue
    return events


def _build_hijri_events(greg_years):
    try:
        from hijridate import Hijri
    except ImportError:
        try:
            from hijri_converter import Hijri
        except ImportError:
            return {}

    events = {}
    min_g = min(greg_years)
    max_g = max(greg_years)
    hijri_start = int((min_g - 622) * (33 / 32)) - 1
    hijri_end   = int((max_g - 622) * (33 / 32)) + 2

    for hy in range(max(hijri_start, 1318), hijri_end + 1):
        for h_month, h_day, label, color, impact in _ISLAMIC_EVENTS:
            try:
                g = Hijri(hy, h_month, h_day).to_gregorian()
                gy, gm = g.year, g.month
                if gy in greg_years:
                    key = (gy, gm)
                    events.setdefault(key, [])
                    events[key].append({
                        "label": label,
                        "color": color,
                        "impact": impact,
                        "impact_color": _IMPACT_COLORS.get(impact, "#718096"),
                        "hijri_date": f"{h_day:02d}/{h_month:02d}/{hy}H",
                        "greg_date": str(g),
                    })
            except Exception:
                continue
    return events


def get_calendrier_promo():
    if _CALENDRIER is None:
        raise FileNotFoundError(
            "Fichier 'calendrier_promotionnel.csv' introuvable. "
            "Placez-le dans 'notebook ml/ventes/' à la racine du projet, "
            "ou copiez-le dans le dossier 'services/'."
        )
    # Le fichier CSV contient des caractères accentués (ex. é) encodés en CP1252/Latin-1.
    df = pd.read_csv(_CALENDRIER, encoding="latin-1")
    df["mois_nom"] = df["month"].map(_MOIS_NOMS)
    df["periode"]  = df["year"].astype(str) + "-" + df["month"].astype(str).str.zfill(2)
    df["ca_ht"]    = df["ca_ht"].round(2)

    greg_years       = sorted(df["year"].unique().tolist())
    hijri_events     = _build_hijri_events(greg_years)
    gregorian_events = _build_gregorian_events(greg_years)

    def _enrich(row):
        info = _SAISON_INFO.get(
            row["saison_label"],
            {"couleur": "#4A5568", "recommandation": "Analyser les donnees."}
        )
        key = (int(row["year"]), int(row["month"]))
        greg_evs = gregorian_events.get(key, [])
        hijri_evs = hijri_events.get(key, [])

        # Recommandation enrichie : priorité aux événements forts qui exposent
        # explicitement une recommandation; sinon fallback sur la recommandation de saison.
        all_evs = greg_evs + hijri_evs
        fort_evs = [e for e in all_evs if e.get("impact") == "fort"]
        recommandation = next(
            (e.get("recommandation") for e in fort_evs if e.get("recommandation")),
            info["recommandation"],
        )

        return {
            "periode":   row["periode"],
            "year":      int(row["year"]),
            "month":     int(row["month"]),
            "mois_nom":  row["mois_nom"],
            "saison_label": row["saison_label"],
            "ca_ht":     row["ca_ht"],
            "couleur":   info["couleur"],
            "recommandation": recommandation,
            "fetes_islamiques":   hijri_evs,
            "fetes_gregoriennes": greg_evs,
        }

    mois_list = [_enrich(row) for _, row in df.iterrows()]

    resume = df.groupby("saison_label").agg(
        nb_mois  =("month", "count"),
        ca_moyen =("ca_ht", "mean")
    ).reset_index()
    resume["ca_moyen"] = resume["ca_moyen"].round(2)

    legende_hijri = [
        {"label": label, "color": color, "impact": impact}
        for _, _, label, color, impact in _ISLAMIC_EVENTS
    ]

    legende_gregorienne = [
        {"label": label, "color": color, "impact": impact}
        for _, _, label, color, impact, _ in _GREGORIAN_EVENTS
    ]

    return {
        "mois": mois_list,
        "resume_saisons": resume.to_dict(orient="records"),
        "legende_hijri": legende_hijri,
        "legende_gregorienne": legende_gregorienne,
        "modele": "KMeans",
        "source": "Notebook Sougui_ML_Ventes_Final",
    }
