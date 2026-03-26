# Sougui.TN — Flask BI Backend

## Project Structure

```
sougui_backend/
├── app.py                        # Flask entry point
├── requirements.txt
├── config/
│   ├── settings.py               # DB URL, API keys
│   └── database.py               # SQLAlchemy engine + helpers
├── routes/
│   ├── kpi_routes.py             # /api/kpis/*
│   ├── ventes_routes.py          # /api/ventes/*
│   ├── commandes_routes.py       # /api/commandes/*
│   └── chat_routes.py            # /api/chat/*
└── services/
    └── chatbot_service.py        # NLP → SQL → Answer pipeline
```

## API Endpoints

| Method | Endpoint                        | Description                        |
|--------|---------------------------------|------------------------------------|
| GET    | /api/health                     | Health check                       |
| GET    | /api/kpis/summary               | KPI cards (CA HT, TTC, orders…)    |
| GET    | /api/kpis/by-month              | Revenue by month (line chart)      |
| GET    | /api/kpis/by-type-vente         | Revenue by sale type (bar chart)   |
| GET    | /api/kpis/by-ville              | Revenue by city (map)              |
| GET    | /api/ventes/top-produits        | Top N products by revenue          |
| GET    | /api/ventes/categories          | Product categories list            |
| GET    | /api/ventes/evolution           | Monthly trend for a product        |
| GET    | /api/commandes/volume           | Orders per month                   |
| GET    | /api/commandes/delais           | Avg processing & delivery delays   |
| GET    | /api/commandes/reclamations     | Complaints & returns per month     |
| POST   | /api/chat/message               | NLP chatbot — question → SQL → answer |
| GET    | /api/chat/history               | Last 20 questions asked            |

## Setup

```bash
# 1. Create virtual environment
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate

# 2. Install dependencies
pip install -r requirements.txt

# 3. Set environment variables
export DATABASE_URL="postgresql+psycopg2://user:password@localhost/sougui_dw"
export ANTHROPIC_API_KEY="sk-ant-..."

# 4. Run the server
python app.py
# → http://localhost:5000
```

## Example Chatbot Call

```bash
curl -X POST http://localhost:5000/api/chat/message \
  -H "Content-Type: application/json" \
  -d '{"question": "Quel est le chiffre d affaires total en 2025 ?"}'
```

Response:
```json
{
  "question": "Quel est le chiffre d affaires total en 2025 ?",
  "sql": "SELECT SUM(Chiffre_d_affaire) FROM FACT_VENTES WHERE YEAR(date_commande) = 2025",
  "data": [{"SUM(Chiffre_d_affaire)": 2850000}],
  "interpretation": "Le CA total HT pour 2025 est de 2 850 000 TND.",
  "recommendation": "Le CA dépasse l'objectif. Concentrez les efforts sur les produits à forte marge.",
  "error": null
}
```

## Next Steps
- Step 2: Add ML prediction endpoints (Prophet for demand, K-Means for segmentation)
- Step 3: Connect the Angular frontend to these endpoints
