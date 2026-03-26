from sqlalchemy import create_engine, text
from flask import current_app
import pandas as pd

_engine = None

def get_engine():
    """Return (and cache) the SQLAlchemy engine."""
    global _engine
    if _engine is None:
        _engine = create_engine(current_app.config["DATABASE_URL"])
    return _engine

def query_df(sql: str, params: dict = None) -> pd.DataFrame:
    """Run a SQL query and return results as a pandas DataFrame."""
    with get_engine().connect() as conn:
        return pd.read_sql(text(sql), conn, params=params)

def query_scalar(sql: str, params: dict = None):
    """Run a SQL query that returns a single scalar value."""
    with get_engine().connect() as conn:
        result = conn.execute(text(sql), params or {})
        row = result.fetchone()
        return row[0] if row else None
