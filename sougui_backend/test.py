import sys; sys.path.insert(0, 'c:/4BI/S2/PI/malek/sougui/sougui_final/sougui_backend'); from app import app; from services.ml_livraison_service import get_livraison_objectifs; import json; 
with app.app_context():
    data = get_livraison_objectifs()
    for obj in data['objectifs']:
        if 'error' in obj['resultat']:
            print(f"Error in {obj['id']}: {obj['resultat']['error'][:200]}")
        else:
            print(f"Success: {obj['id']}")
