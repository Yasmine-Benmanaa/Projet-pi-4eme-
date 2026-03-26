from flask import Flask
from flask_cors import CORS
from config.settings import Config
from routes.kpi_routes import kpi_bp
from routes.ventes_routes import ventes_bp
from routes.commandes_routes import commandes_bp
from routes.chat_routes import chat_bp
from routes.ml_routes import ml_bp
from routes.ai_routes import ai_bp          # ← nouveau

app = Flask(__name__)
app.config.from_object(Config)

CORS(app, resources={r"/api/*": {"origins": "*"}})

app.register_blueprint(kpi_bp,        url_prefix="/api/kpis")
app.register_blueprint(ventes_bp,     url_prefix="/api/ventes")
app.register_blueprint(commandes_bp,  url_prefix="/api/commandes")
app.register_blueprint(chat_bp,       url_prefix="/api/chat")
app.register_blueprint(ml_bp,         url_prefix="/api/ml")
app.register_blueprint(ai_bp,         url_prefix="/api/ai")   # ← nouveau

@app.route("/api/health")
def health():
    return {"status": "ok", "project": "Sougui.TN BI Backend"}

if __name__ == "__main__":
    app.run(debug=True, port=5000)