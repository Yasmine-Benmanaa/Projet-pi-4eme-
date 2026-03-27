"""
routes/ai/__init__.py
---------------------
Crée le Blueprint unique « ai » puis importe les modules de routes
pour qu'ils enregistrent leurs endpoints sur ce blueprint.
"""

from flask import Blueprint

ai_bp = Blueprint("ai", __name__)

# Les imports ci-dessous doivent être APRÈS la création de ai_bp
# pour éviter les imports circulaires.
from . import image_routes       # noqa: E402, F401
from . import tendances_routes   # noqa: E402, F401
from . import suggestions_routes # noqa: E402, F401

