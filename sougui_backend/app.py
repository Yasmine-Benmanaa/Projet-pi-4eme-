import sys, os

# Ensure the venv site-packages are first in sys.path.
# Flask's watchdog reloader spawns a child process with sys.executable
# pointing to the base Anaconda Python, bypassing venv activation.
# This block restores the correct package priority.
_here = os.path.dirname(os.path.abspath(__file__))
_venv_site = os.path.join(_here, ".venv", "Lib", "site-packages")
if os.path.isdir(_venv_site) and _venv_site not in sys.path:
    sys.path.insert(0, _venv_site)
elif os.path.isdir(_venv_site):
    # Move it to the front if already present
    sys.path.remove(_venv_site)
    sys.path.insert(0, _venv_site)

from flask import Flask
from flask_cors import CORS
from config.settings import Config
from routes.kpi_routes import kpi_bp
from routes.ventes_routes import ventes_bp
from routes.commandes_routes import commandes_bp
from routes.chat_routes import chat_bp
from routes.ml_routes import ml_bp
from routes.ai import ai_bp
# Imports à ajouter après les imports existants
from routes.ml_ventes_routes import ml_ventes_bp
from routes.decisional_routes import decisional_bp
from routes.demand_prediction_routes import demand_bp
from routes.ml_livraison_routes import ml_livraison_bp

app = Flask(__name__)
app.config.from_object(Config)

CORS(app, resources={r"/api/*": {"origins": "*"}})

app.register_blueprint(kpi_bp,        url_prefix="/api/kpis")
app.register_blueprint(ventes_bp,     url_prefix="/api/ventes")
app.register_blueprint(commandes_bp,  url_prefix="/api/commandes")
app.register_blueprint(chat_bp,       url_prefix="/api/chat")
app.register_blueprint(ml_bp,         url_prefix="/api/ml")
app.register_blueprint(ai_bp,         url_prefix="/api/ai")
# Enregistrements à ajouter après app.register_blueprint(ml_bp, ...)
app.register_blueprint(ml_ventes_bp,  url_prefix="/api/ml")
app.register_blueprint(decisional_bp,  url_prefix="/api/decisional")
app.register_blueprint(demand_bp,      url_prefix="/api/demand")
app.register_blueprint(ml_livraison_bp, url_prefix="/api/ml")

@app.route("/api/health")
def health():
    return {"status": "ok", "project": "Sougui.TN BI Backend"}


if __name__ == "__main__":
    app.run(debug=True, port=5000)