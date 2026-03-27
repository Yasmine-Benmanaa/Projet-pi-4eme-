# Sougui.TN — Flask BI Backend

Backend Business Intelligence pour **Sougui.TN**, plateforme e-commerce d'artisanat tunisien.
Fournit des APIs REST pour les KPIs, l'analyse des ventes, les prédictions ML et les fonctionnalités d'Intelligence Artificielle — **entièrement en local via Ollama**, sans dépendance à aucune API cloud.

---

## Table des matières

1. [Architecture & Structure](#1-architecture--structure)
2. [Prérequis](#2-prérequis)
3. [Installation & Démarrage](#3-installation--démarrage)
4. [Configuration](#4-configuration)
5. [Base de données (Data Warehouse)](#5-base-de-données-data-warehouse)
6. [Endpoints API — Référence complète](#6-endpoints-api--référence-complète)
   - [Health](#61-health)
   - [KPIs](#62-kpis)
   - [Ventes](#63-ventes)
   - [Commandes](#64-commandes)
   - [Chatbot BI (NLP → SQL)](#65-chatbot-bi-nlp--sql)
   - [ML — Prédictions](#66-ml--prédictions)
   - [IA Créative (Ollama)](#67-ia-créative-ollama)
7. [Architecture IA — Pipelines Ollama](#7-architecture-ia--pipelines-ollama)
8. [Exemples de requêtes](#8-exemples-de-requêtes)

---

## 1. Architecture & Structure

```
sougui_backend/
├── app.py                        # Point d'entrée Flask — enregistrement des Blueprints
├── requirements.txt              # Dépendances Python
│
├── config/
│   ├── settings.py               # Variables de configuration (DB URL, Ollama URL/modèles)
│   └── database.py               # Moteur SQLAlchemy + helpers query_df / query_scalar
│
├── routes/
│   ├── kpi_routes.py             # /api/kpis/*   — KPIs et recommandations produits
│   ├── ventes_routes.py          # /api/ventes/* — Classements, catégories, évolution
│   ├── commandes_routes.py       # /api/commandes/* — Volume, délais, réclamations
│   ├── chat_routes.py            # /api/chat/*   — Chatbot NLP → SQL → réponse
│   ├── ml_routes.py              # /api/ml/*     — Prédictions Prophet/ARIMA/MA
│   └── ai_routes.py              # /api/ai/*     — Analyse image LLaVA, Tendances, Suggestions
│
└── services/
    ├── chatbot_service.py        # Pipeline NLP→SQL : LLM + exécution DW + réponse
    └── prediction_service.py     # Modèles ML : Prophet, ARIMA, Moving Average
```

---

## 2. Prérequis

| Composant | Version minimale | Notes |
|---|---|---|
| Python | 3.10+ | Testé avec 3.11 (Anaconda) |
| PostgreSQL | 13+ | Data Warehouse `SOUGUI-DW` |
| Ollama | dernière | `ollama serve` sur le port 11434 |
| llama3.2 | — | `ollama pull llama3.2` |
| llava | — | `ollama pull llava` (analyse d'image) |
| Pillow | 10+ | `pip install Pillow` (redimensionnement images) |

---

## 3. Installation & Démarrage

```bash
# 1. Cloner / ouvrir le projet
cd sougui_backend

# 2. Créer l'environnement virtuel
python -m venv venv
# Windows :
venv\Scripts\activate
# Linux/Mac :
source venv/bin/activate

# 3. Installer les dépendances
pip install -r requirements.txt
pip install Pillow        # pour l'analyse d'images

# 4. Vérifier qu'Ollama est lancé et que les modèles sont disponibles
ollama list               # doit afficher llama3.2 et llava
ollama serve              # si pas encore lancé

# 5. Démarrer le serveur Flask
python app.py
# → http://localhost:5000
```

---

## 4. Configuration

Toutes les valeurs sont dans `config/settings.py` et peuvent être surchargées par variables d'environnement :

| Variable d'env | Valeur par défaut | Description |
|---|---|---|
| `DATABASE_URL` | `postgresql+psycopg2://postgres:1313@localhost:5432/SOUGUI-DW` | Connexion PostgreSQL |
| `OLLAMA_URL` | `http://localhost:11434` | URL du serveur Ollama |
| `OLLAMA_MODEL` | `llama3.2` | Modèle texte (chatbot, tendances, suggestions) |
| `OLLAMA_VISION_MODEL` | `llava` | Modèle vision (analyse d'image produit) |

Exemple de surcharge (PowerShell) :
```powershell
$env:DATABASE_URL = "postgresql+psycopg2://user:pass@localhost/SOUGUI-DW"
$env:OLLAMA_MODEL = "llama3.2"
python app.py
```

---

## 5. Base de données (Data Warehouse)

Le DW PostgreSQL `SOUGUI-DW` suit un schéma en étoile :

**Tables de faits :**
- `fact_ventes` — transactions de vente (montant_ht, montant_ttc, montant_tva)
- `fact_livraison` — livraisons (quantité, total, méthode, ville)
- `fact_reclamation` — réclamations clients (motif, quantité retournée, prix)
- `fact_achat` — achats fournisseurs (montantht, tva, montanttttc)

**Dimensions :**
- `dim_produit` — catalogue produits (nom, catégorie, prix, stock, rating)
- `dim_client` — clients (code, nom, matricule fiscale, ville, type)
- `dim_fournisseur` — fournisseurs (nom, catégorie, URL, état)
- `dim_temp` — calendrier (date, jour, semaine, mois, trimestre, année)
- `dim_localisation` — géographie (pays, région, ville, code postal)
- `dim_type_vente`, `dim_methode_livraison`, `dim_mode_paiement`, `dim_motif`
- `dim_ext_event` — événements culturels tunisiens (Aïd, Ramadan, festivals…)

---

## 6. Endpoints API — Référence complète

### 6.1 Health

| Méthode | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Vérification que le serveur est opérationnel |

**Réponse :**
```json
{ "status": "ok", "project": "Sougui.TN BI Backend" }
```

---

### 6.2 KPIs

| Méthode | Endpoint | Description |
|---|---|---|
| GET | `/api/kpis/summary` | Chiffre d'affaires HT/TTC, nombre de commandes, marge totale et taux de marge |
| GET | `/api/kpis/recommendations` | 3 listes : produits à promouvoir, jamais vendus, en rupture mais demandés |

**Exemple `/api/kpis/summary` :**
```json
{
  "total_revenue_ht": 125430.50,
  "total_revenue_ttc": 148259.39,
  "nb_orders": 1847,
  "total_marge": 31357.63,
  "taux_marge_pct": 25.0,
  "kpi_status": { "ca": "vert", "marge": "vert" }
}
```

**Exemple `/api/kpis/recommendations` :**
```json
{
  "a_promouvoir": [{ "nom": "Assiette Hbiba", "categorie": "Céramique", "prix": 45.0, "nb_ventes": 2 }],
  "jamais_vendus": [{ "nom": "Plateau Zellige", "categorie": "Décoration", "prix": 89.0 }],
  "rupture_demandee": [{ "nom": "Fouta Sahara", "categorie": "Textiles", "nb_reclamations": 12 }]
}
```

---

### 6.3 Ventes

| Méthode | Endpoint | Paramètres | Description |
|---|---|---|---|
| GET | `/api/ventes/top-produits` | `limit` (défaut 10), `categorie` (défaut "Tout") | Top N produits par CA HT |
| GET | `/api/ventes/categories` | — | Liste de toutes les catégories produit |
| GET | `/api/ventes/evolution` | `produit_id`, `annees` (défaut 2) | Évolution mensuelle du CA d'un produit |

---

### 6.4 Commandes

| Méthode | Endpoint | Paramètres | Description |
|---|---|---|---|
| GET | `/api/commandes/volume` | `year` (optionnel) | Nombre de commandes par mois |
| GET | `/api/commandes/delais` | — | Délai moyen de traitement et de livraison (en jours) |
| GET | `/api/commandes/reclamations` | — | Réclamations et quantités retournées par mois |

---

### 6.5 Chatbot BI (NLP → SQL)

| Méthode | Endpoint | Description |
|---|---|---|
| POST | `/api/chat/message` | Pose une question en langage naturel → génère SQL → exécute → retourne réponse |
| GET | `/api/chat/history` | Retourne les 20 dernières questions posées (mémoire en session) |

**Corps de requête :**
```json
{ "question": "Quels sont les 5 produits les plus vendus ?" }
```

**Réponse :**
```json
{
  "question": "Quels sont les 5 produits les plus vendus ?",
  "sql": "SELECT dim_produit.nom, COUNT(fact_ventes.pk_vente) AS nb_ventes FROM fact_ventes JOIN dim_produit ON fact_ventes.fk_produit = dim_produit.id_produit GROUP BY dim_produit.nom ORDER BY nb_ventes DESC LIMIT 5",
  "data": [
    { "nom": "Assiette Hbiba", "nb_ventes": 234 },
    { "nom": "Fouta Premium", "nb_ventes": 198 }
  ],
  "interpretation": "Voici les 5 produits les plus vendus sur Sougui.TN.",
  "recommendation": "Concentrez vos stocks et campagnes sur ces références à fort volume.",
  "error": null
}
```

---

### 6.6 ML — Prédictions

| Méthode | Endpoint | Paramètres | Description |
|---|---|---|---|
| GET | `/api/ml/predict/ventes` | `periods` (1-24, défaut 6), `method` (auto/prophet/arima) | Prévision mensuelle du CA |
| GET | `/api/ml/predict/top-produits` | `periods` (défaut 3), `top` (défaut 5) | Prévision pour le top N produits |
| GET | `/api/ml/status` | — | Vérifie quelles librairies ML sont installées |

**Méthodes de prédiction (sélection automatique) :**
1. **Prophet** (priorité 1) — modèle Facebook, intègre les fêtes tunisiennes depuis `dim_ext_event` (Ramadan 30 jours, Aïd, festivals, Black Friday)
2. **ARIMA(2,1,1)** (fallback) — si Prophet n'est pas installé
3. **Moving Average sur 3 mois** (fallback final) — toujours disponible, sans dépendance externe

---

### 6.7 IA Créative (Ollama)

| Méthode | Endpoint | Description |
|---|---|---|
| POST | `/api/ai/analyse-image` | Upload d'une photo produit → analyse commerciale complète (LLaVA + llama3.2) |
| GET | `/api/ai/tendances` | Tendances actuelles du marché artisanal tunisien (llama3.2) |
| GET | `/api/ai/suggestions` | 5 idées de nouveaux produits basées sur les gaps du catalogue (llama3.2) |

**Corps de requête `/api/ai/analyse-image` :**
```
Content-Type: multipart/form-data
Champ : image (fichier JPEG/PNG)
```

**Réponse `/api/ai/analyse-image` :**
```json
{
  "_description_visuelle": "Plat de cuisson rectangulaire en céramique blanche avec motifs bleus...",
  "nom_suggere": "Plat Four Bleu de Fès — Collection Méditerranée",
  "categorie": "Céramique",
  "score_potentiel": 82,
  "prix_recommande": 65.0,
  "estimation_mensuelle": 25,
  "potentiel_vente": "Élevé",
  "analyse": "Ce plat artisanal combine fonctionnalité et esthétique...",
  "points_forts": ["Design artisanal authentique", "Usage cuisine et décoration"],
  "points_amelioration": ["Prévoir emballage cadeau", "Ajouter description matière"],
  "recommandations": ["Positionner sur les cadeaux de mariage", "Créer un set avec bols assortis"]
}
```

---

## 7. Architecture IA — Pipelines Ollama

### Pipeline Analyse d'Image (2 étapes)

```
Image uploadée (JPEG/PNG)
        │
        ▼ [_resize_image()] — redimensionne à max 800px (Pillow)
        │
        ▼ [Étape 1 — LLaVA (vision)]
          Prompt court : "Décris précisément ce que tu vois :
          type d'objet, matériau, couleurs, motifs décoratifs..."
        │
        ▼ description textuelle précise (ex: "plat en céramique blanche, motifs bleus geometriques")
        │
        ▼ [Étape 2 — llama3.2 (texte)]
          Prompt : "À partir de cette description d'un produit artisanal tunisien,
          génère l'analyse commerciale complète en JSON..."
          Contraintes prix : céramique 25-120 TND, textiles 20-90 TND, etc.
        │
        ▼ JSON analyse commerciale
```

**Pourquoi 2 étapes ?**
- LLaVA fait une seule chose : **voir et décrire** — precision maximale
- llama3.2 fait une seule chose : **raisonner et formater JSON** — cohérence maximale
- Séparation des responsabilités = moins d'hallucinations

### Pipeline Chatbot BI (3 étapes)

```
Question utilisateur en français
        │
        ▼ [llama3.2 — temperature=0.0]
          System prompt : schéma complet du DW (tables, colonnes, jointures)
          + few-shot examples (3 Q&A PostgreSQL)
        │
        ▼ JSON : { "sql": "...", "interpretation": "...", "recommendation": "..." }
        │
        ▼ [_fix_aliases()] — corrige les alias non définis (p. → dim_produit.)
        │
        ▼ [query_df(sql)] — exécution sur PostgreSQL SOUGUI-DW
        │
        ▼ Réponse finale : question + SQL + data + interprétation + recommandation
```

### Pipeline Tendances / Suggestions

```
[llama3.2 — num_predict=1500/1800]
Prompt inline JSON compact (une seule ligne)
+ contexte DW (prix moyens, catégories, CA)
+ contraintes de prix marché tunisien
        │
        ▼ [_extract_json()] — extraction robuste avec regex
        ▼ JSON tendances ou suggestions
```

---

## 8. Exemples de requêtes

### Chatbot BI
```bash
curl -X POST http://localhost:5000/api/chat/message \
  -H "Content-Type: application/json" \
  -d '{"question": "Quel est le chiffre d affaires total TTC ?"}'
```

### Analyse d'image produit
```bash
curl -X POST http://localhost:5000/api/ai/analyse-image \
  -F "image=@/chemin/vers/produit.jpg"
```

### Prédiction des ventes (6 mois, méthode automatique)
```bash
curl http://localhost:5000/api/ml/predict/ventes?periods=6&method=auto
```

### Tendances marché
```bash
curl http://localhost:5000/api/ai/tendances
```

### Suggestions nouveaux produits
```bash
curl http://localhost:5000/api/ai/suggestions
```
