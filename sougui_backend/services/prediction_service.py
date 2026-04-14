import pandas as pd
import numpy as np
from config.database import query_df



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


def predict_moving_average(periods: int = 6, months_back: int = 12):
    """Moyenne Mobile (fenêtre 3 mois) avec intervalles de confiance."""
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
            "lower":     round(max(pred - 1.96 * std, 0), 2),
            "upper":     round(pred + 1.96 * std, 2),
            "is_forecast": True
        })
        series.append(pred)
    return result


def predict_exp_smoothing(periods: int = 6, months_back: int = 12):
    """Lissage Exponentiel Simple (Holt-Winters) avec trend et saisonnalité."""
    try:
        from statsmodels.tsa.holtwinters import ExponentialSmoothing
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

    # Holt (trend) si < 24 pts, Holt-Winters (trend+saison) si >= 24 pts
    n = len(series)
    if n >= 24:
        model = ExponentialSmoothing(series, trend="add", seasonal="add", seasonal_periods=12)
    elif n >= 4:
        model = ExponentialSmoothing(series, trend="add", seasonal=None)
    else:
        model = ExponentialSmoothing(series, trend=None, seasonal=None)

    fitted = model.fit(optimized=True)
    forecast = fitted.forecast(periods)

    # Intervalles approx. basés sur l'erreur résiduelle
    residuals = series - fitted.fittedvalues
    sigma = float(residuals.std()) if len(residuals) > 1 else float(series.mean()) * 0.1

    result = []
    for date, val in series.items():
        result.append({
            "date": date.strftime("%Y-%m"), "label": date.strftime("%b %Y"),
            "actual": round(float(val), 2), "predicted": round(float(val), 2),
            "lower": None, "upper": None, "is_forecast": False
        })

    last_date = series.index[-1]
    for i, val in enumerate(forecast):
        date = last_date + pd.DateOffset(months=i + 1)
        margin = 1.96 * sigma * np.sqrt(i + 1)
        result.append({
            "date": date.strftime("%Y-%m"), "label": date.strftime("%b %Y"),
            "actual": None,
            "predicted": round(max(float(val), 0), 2),
            "lower":     round(max(float(val) - margin, 0), 2),
            "upper":     round(float(val) + margin, 2),
            "is_forecast": True
        })
    return result


def get_prediction(periods: int = 6, method: str = "auto", months_back: int = 12):
    if method == "arima":
        return {"method": "ARIMA", "data": predict_arima(periods, months_back)}
    if method == "moving_average":
        return {"method": "Moyenne Mobile", "data": predict_moving_average(periods, months_back)}
    if method == "exp_smoothing":
        return {"method": "Lissage Exponentiel", "data": predict_exp_smoothing(periods, months_back)}
    # auto : ARIMA en priorité, fallback sur les autres
    try:
        return {"method": "ARIMA", "data": predict_arima(periods, months_back)}
    except Exception:
        pass
    try:
        return {"method": "Lissage Exponentiel", "data": predict_exp_smoothing(periods, months_back)}
    except Exception:
        pass
    return {"method": "Moyenne Mobile", "data": predict_moving_average(periods, months_back)}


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