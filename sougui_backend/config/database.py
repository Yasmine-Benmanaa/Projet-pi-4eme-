from sqlalchemy import create_engine, text
from flask import current_app
import pandas as pd
import traceback

_engine = None

def get_engine():
    global _engine
    if _engine is None:
        _engine = create_engine(current_app.config["DATABASE_URL"])
    return _engine

def query_df(sql: str, params: dict = None) -> pd.DataFrame:
    try:
        with get_engine().connect() as conn:
            return pd.read_sql(text(sql), conn, params=params)
    except Exception:
        print("\n===== SQL QUI A ÉCHOUÉ =====")
        print(sql)
        print("===== TRACEBACK =====")
        traceback.print_exc()
        raise

def query_scalar(sql: str, params: dict = None):
    try:
        with get_engine().connect() as conn:
            result = conn.execute(text(sql), params or {})
            row = result.fetchone()
            return row[0] if row else None
    except Exception:
        print("\n===== SQL SCALAR QUI A ÉCHOUÉ =====")
        print(sql)
        print("===== TRACEBACK =====")
        traceback.print_exc()
        raise