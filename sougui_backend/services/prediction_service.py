import pandas as pd
import numpy as np
from config.database import query_df


def get_tunisian_holidays_from_db() -> pd.DataFrame:
    """
    Charge les fêtes et événements directement depuis dim_ext_event.
    Filtre uniquement les types 'fete', 'festival', 'evenement'.
    """
    df = query_df("""
        SELECT
            name  AS holiday,
            date  AS ds,
            type
        FROM dim_ext_event
        WHERE date IS NOT NULL
          AND type IN ('fete', 'festival', 'evenement')
        ORDER BY date
    """)

    if df.empty:
        return pd.DataFrame(columns=["holiday", "ds", "lower_window", "upper_window"])

    df["ds"] = pd.to_datetime(df["ds"], errors="coerce")
    df = df.dropna(subset=["ds"])

    # Fenêtres d'impact selon le type
    def get_windows(row):
        if row["type"] == "fete":
            return pd.Series({"lower_window": -3, "upper_window": 3})
        elif row["type"] == "festival":
            return pd.Series({"lower_window": -7, "upper_window": 7})
        else:  # evenement
            return pd.Series({"lower_window": -2, "upper_window": 2})

    windows = df.apply(get_windows, axis=1)
    df = pd.concat([df[["holiday", "ds"]], windows], axis=1)

    # Ajouter Ramadan manuellement (non présent avec fenêtre 30j)
    ramadan = pd.DataFrame([
        {"holiday": "Ramadan", "ds": pd.Timestamp("2023-03-23"), "lower_window": 0, "upper_window": 30},
        {"holiday": "Ramadan", "ds": pd.Timestamp("2024-03-11"), "lower_window": 0, "upper_window": 30},
        {"holiday": "Ramadan", "ds": pd.Timestamp("2025-03-01"), "lower_window": 0, "upper_window": 30},
        {"holiday": "Ramadan", "ds": pd.Timestamp("2026-02-18"), "lower_window": 0, "upper_window": 30},
    ])

    # Black Friday
    black_friday = pd.DataFrame([
        {"holiday": "Black_Friday", "ds": pd.Timestamp("2023-11-24"), "lower_window": -3, "upper_window": 3},
        {"holiday": "Black_Friday", "ds": pd.Timestamp("2024-11-29"), "lower_window": -3, "upper_window": 3},
        {"holiday": "Black_Friday", "ds": pd.Timestamp("2025-11-28"), "lower_window": -3, "upper_window": 3},
        {"holiday": "Black_Friday", "ds": pd.Timestamp("2026-11-27"), "lower_window": -3, "upper_window": 3},
    ])

    result = pd.concat([df, ramadan, black_friday], ignore_index=True)
    return result


def get_sales_history(months_back: int = 12) -> pd.DataFrame:
    df = query_df(f"""
        SELECT
            t.yearr        AS annee,
            t.month        AS mois,
            t.monthname    AS mois_nom,
            SUM(v.montant_ht)  AS ca_ht,
            COUNT(v.pk_vente)  AS nb_ventes
        FROM fact_ventes v
        JOIN dim_temp t ON v.fk_date = t.pk_date
        GROUP BY t.yearr, t.month, t.monthname
        ORDER BY t.yearr DESC, t.month DESC
        LIMIT {months_back}
    """)
    df = df.sort_values(["annee", "mois"]).reset_index(drop=True)
    return df


def predict_prophet(periods: int = 6, months_back: int = 12):
    try:
        from prophet import Prophet
    except ImportError:
        raise ImportError("prophet not installed. Run: conda install -c conda-forge prophet")

    df = get_sales_history(months_back)
    if df.empty:
        raise ValueError("Aucune donnée dans fact_ventes")

    df["ds"] = pd.to_datetime(
        df["annee"].astype(str) + "-" + df["mois"].astype(str).str.zfill(2) + "-01"
    )
    df["y"] = df["ca_ht"].astype(float)

    # Charger les fêtes depuis la DB
    try:
        holidays = get_tunisian_holidays_from_db()
    except Exception:
        holidays = None

    model = Prophet(
        holidays=holidays if (holidays is not None and not holidays.empty) else None,
        yearly_seasonality=True,
        weekly_seasonality=False,
        daily_seasonality=False,
        seasonality_mode="multiplicative",
        holidays_prior_scale=15.0,
        changepoint_prior_scale=0.1
    )
    model.fit(df[["ds", "y"]])

    future = model.make_future_dataframe(periods=periods, freq="MS")
    forecast = model.predict(future)

    result = []
    hist_map = dict(zip(df["ds"].dt.strftime("%Y-%m"), df["y"]))

    for _, row in forecast.iterrows():
        key = row["ds"].strftime("%Y-%m")
        result.append({
            "date":        key,
            "label":       row["ds"].strftime("%b %Y"),
            "actual":      round(hist_map[key], 2) if key in hist_map else None,
            "predicted":   round(max(row["yhat"], 0), 2),
            "lower":       round(max(row["yhat_lower"], 0), 2),
            "upper":       round(max(row["yhat_upper"], 0), 2),
            "is_forecast": key not in hist_map
        })
    return result


def predict_arima(periods: int = 6, months_back: int = 12):
    try:
        from statsmodels.tsa.arima.model import ARIMA
    except ImportError:
        raise ImportError("statsmodels not installed.")

    df = get_sales_history(months_back)
    if df.empty:
        raise ValueError("Aucune donnée dans fact_ventes")

    df["ds"] = pd.to_datetime(
        df["annee"].astype(str) + "-" + df["mois"].astype(str).str.zfill(2) + "-01"
    )
    df = df.set_index("ds").sort_index()
    series = df["ca_ht"].astype(float)

    model = ARIMA(series, order=(2, 1, 1))
    fitted = model.fit()
    forecast = fitted.forecast(steps=periods)
    conf_int = fitted.get_forecast(steps=periods).conf_int()

    result = []
    for date, val in series.items():
        result.append({
            "date": date.strftime("%Y-%m"), "label": date.strftime("%b %Y"),
            "actual": round(float(val), 2), "predicted": round(float(val), 2),
            "lower": None, "upper": None, "is_forecast": False
        })

    last_date = series.index[-1]
    for i, (val, (low, high)) in enumerate(zip(forecast, conf_int.values)):
        date = last_date + pd.DateOffset(months=i + 1)
        result.append({
            "date": date.strftime("%Y-%m"), "label": date.strftime("%b %Y"),
            "actual": None,
            "predicted": round(max(float(val), 0), 2),
            "lower": round(max(float(low), 0), 2),
            "upper": round(max(float(high), 0), 2),
            "is_forecast": True
        })
    return result


def _simple_ma(periods: int = 6, months_back: int = 12):
    df = get_sales_history(months_back)
    df["ds"] = pd.to_datetime(
        df["annee"].astype(str) + "-" + df["mois"].astype(str).str.zfill(2) + "-01"
    )
    df = df.sort_values("ds")
    series = df["ca_ht"].astype(float).tolist()

    result = []
    for d, v in zip(df["ds"].tolist(), series):
        result.append({
            "date": d.strftime("%Y-%m"), "label": d.strftime("%b %Y"),
            "actual": round(v, 2), "predicted": round(v, 2),
            "lower": None, "upper": None, "is_forecast": False
        })

    window = 3
    for i in range(periods):
        last_vals = series[-window:]
        pred = float(np.mean(last_vals))
        std  = float(np.std(last_vals)) if len(last_vals) > 1 else pred * 0.1
        next_date = pd.to_datetime(result[-1]["date"]) + pd.DateOffset(months=1)
        result.append({
            "date": next_date.strftime("%Y-%m"), "label": next_date.strftime("%b %Y"),
            "actual": None,
            "predicted": round(max(pred, 0), 2),
            "lower": round(max(pred - std, 0), 2),
            "upper": round(pred + std, 2),
            "is_forecast": True
        })
        series.append(pred)
    return result


def get_prediction(periods: int = 6, method: str = "auto", months_back: int = 12):
    if method == "prophet":
        return {"method": "Prophet + dim_ext_event", "data": predict_prophet(periods, months_back)}
    if method == "arima":
        return {"method": "ARIMA", "data": predict_arima(periods, months_back)}
    try:
        return {"method": "Prophet + dim_ext_event", "data": predict_prophet(periods, months_back)}
    except Exception:
        pass
    try:
        return {"method": "ARIMA", "data": predict_arima(periods, months_back)}
    except Exception:
        pass
    return {"method": "Moving Average", "data": _simple_ma(periods, months_back)}


def get_top_products_prediction(periods: int = 3, top_n: int = 5):
    df = query_df("""
        SELECT
            p.nom             AS produit,
            t.yearr           AS annee,
            t.month           AS mois,
            SUM(v.montant_ht) AS ca_ht
        FROM fact_ventes v
        JOIN dim_temp t    ON v.fk_date    = t.pk_date
        JOIN dim_produit p ON v.fk_produit = p.id_produit
        GROUP BY p.nom, t.yearr, t.month
        ORDER BY p.nom, t.yearr, t.month
    """)

    if df.empty:
        return []

    top = df.groupby("produit")["ca_ht"].sum().nlargest(top_n).index.tolist()
    results = []
    for prod in top:
        sub    = df[df["produit"] == prod].copy()
        series = sub["ca_ht"].astype(float).tolist()
        window = min(3, len(series))
        pred   = float(np.mean(series[-window:])) if series else 0
        results.append({
            "produit":               prod,
            "ca_historique":         round(float(sub["ca_ht"].sum()), 2),
            "prediction_next_month": round(max(pred, 0), 2),
            "tendance": "hausse" if len(series) >= 2 and series[-1] > series[-2] else "baisse"
        })
    return results