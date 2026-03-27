# Sougui.TN — Angular BI Frontend

Interface Business Intelligence pour **Sougui.TN**, plateforme e-commerce d'artisanat tunisien.
Application Angular 17 standalone qui consomme les APIs Flask du backend BI et affiche tableaux de bord, prédictions ML et fonctionnalités d'Intelligence Artificielle locale (Ollama).

---

## Table des matières

1. [Architecture & Structure](#1-architecture--structure)
2. [Prérequis](#2-prérequis)
3. [Installation & Démarrage](#3-installation--démarrage)
4. [Routes & Pages](#4-routes--pages)
5. [Composants](#5-composants)
6. [Service API](#6-service-api)
7. [Intégration IA locale (Ollama)](#7-intégration-ia-locale-ollama)
8. [Configuration](#8-configuration)

---

## 1. Architecture & Structure

```
sougui_frontend/
├── angular.json                      # Configuration Angular CLI
├── package.json                      # Dépendances npm (Angular 17.3)
├── tsconfig.json                     # Configuration TypeScript 5.4
└── src/
    ├── index.html                    # Point d'entrée HTML
    ├── main.ts                       # Bootstrap de l'application
    ├── styles.css                    # Styles globaux
    └── app/
        ├── app.config.ts             # Configuration standalone (provideHttpClient, router)
        ├── app.routes.ts             # Définition des routes
        ├── app.component.ts          # Root component (sidebar navigation + router-outlet)
        ├── services/
        │   └── api.service.ts        # Service HTTP centralisé — toutes les APIs backend
        └── components/
            ├── dashboard/            # Page principale — KPIs + Power BI embed
            │   └── dashboard.component.ts
            ├── chatbot/              # Chatbot NLP→SQL — interface conversationnelle
            │   └── chatbot.component.ts
            ├── prediction/           # Prédictions ML — courbes ARIMA/Prophet
            │   └── prediction.component.ts
            └── intelligence/         # Intelligence IA — analyse image, tendances, suggestions
                └── intelligence.component.ts
```

**Architecture standalone Angular 17** : chaque composant déclare ses propres imports (`CommonModule`, `FormsModule`) — pas de NgModule centralisé.

---

## 2. Prérequis

| Composant | Version | Notes |
|---|---|---|
| Node.js | 18+ | LTS recommandé |
| Angular CLI | 17.x | `npm install -g @angular/cli` |
| Backend Flask | — | Doit tourner sur `http://localhost:5000` |
| Ollama | dernière | Pour les fonctionnalités IA (`ollama serve`) |

---

## 3. Installation & Démarrage

```bash
# 1. Aller dans le dossier frontend
cd sougui_frontend

# 2. Installer les dépendances
npm install

# 3. Lancer le serveur de développement
npm start
# → http://localhost:4200

# 4. Build de production
npm run build
# → dist/sougui-angular/
```

> ⚠️ Le backend Flask **doit être démarré** avant le frontend (`python app.py` dans `sougui_backend/`).

---

## 4. Routes & Pages

| Route | Composant | Description |
|---|---|---|
| `/` | `DashboardComponent` | KPI cards + rapport Power BI embarqué |
| `/chat` | `ChatbotComponent` | Assistant BI conversationnel (NLP → SQL) |
| `/prediction` | `PredictionComponent` | Prédictions de ventes (ARIMA / Prophet) |
| `/intelligence` | `IntelligenceComponent` | Analyse image, tendances marché, nouvelles idées |
| `**` | — | Redirection vers `/` |

---

## 5. Composants

### 5.1 DashboardComponent (`/`)

**Rôle :** Vue d'ensemble des KPIs de la plateforme.

**Fonctionnalités :**
- **KPI Bar** : Chiffre d'affaires HT, CA TTC, nombre de commandes, taux de marge — avec indicateurs colorés (vert/rouge)
- **Rapport Power BI** : `<iframe>` embarqué pointant vers le rapport Power BI cloud de Sougui.TN
- **Recommandations produits** : 3 listes — produits à promouvoir, jamais vendus, en rupture mais demandés
- **Données en direct** depuis le backend Flask via `ApiService`

**APIs utilisées :**
- `GET /api/kpis/summary` → KPI cards
- `GET /api/kpis/recommendations` → recommandations produits

---

### 5.2 ChatbotComponent (`/chat`)

**Rôle :** Interface conversationnelle connectée au pipeline NLP → SQL → réponse.

**Fonctionnalités :**
- **Interface chat** avec historique de messages (rôle `user` / `assistant`)
- **Affichage SQL** : chaque réponse affiche la requête PostgreSQL générée (bloc repliable)
- **Tableau de résultats** : les données retournées par le DW sont présentées sous forme de table HTML
- **Recommandation BI** : conseil stratégique joint à chaque réponse
- **Questions suggérées** dans la sidebar (clic → pré-remplit le champ)
- **Capacités analytiques** listées (CA, produits, clients, livraisons, réclamations)

**Interface `Message` :**
```typescript
interface Message {
  role: 'user' | 'assistant';
  text: string;
  sql?: string;
  data?: any[];
  recommendation?: string;
  loading?: boolean;
  error?: string;
}
```

**APIs utilisées :**
- `POST /api/chat/message` body: `{ question: string }` → réponse complète
- `GET /api/chat/history` → 20 dernières questions

---

### 5.3 PredictionComponent (`/prediction`)

**Rôle :** Visualisation des prédictions de CA par méthode ML.

**Fonctionnalités :**
- **Sélecteur de méthode** : ARIMA ou Prophet (dropdown)
- **Sélecteur de périodes** : 3, 6 ou 12 mois à prédire
- **Sélecteur d'historique** : 6, 12 ou 24 mois d'historique utilisés pour le modèle
- **Graphique en courbes** : historique (trait plein) + prédictions (trait pointillé) dessinés sur `<canvas>`
- **Top produits** : tableau des prévisions pour les 5 meilleurs produits

**APIs utilisées :**
- `GET /api/ml/predict/ventes?periods=6&method=auto&months_back=12`
- `GET /api/ml/predict/top-produits?periods=3&top=5`

---

### 5.4 IntelligenceComponent (`/intelligence`)

**Rôle :** Interface pour les 3 fonctionnalités d'IA créative, toutes propulsées par **Ollama en local**.

**3 onglets :**

#### Onglet 1 — Analyse Image (📸)
- **Zone de drag-and-drop** pour uploader une photo produit (JPEG/PNG)
- Prévisualisation de l'image avant envoi
- **Score de potentiel** (0–100) avec jauge colorée
- Affichage structuré : nom suggéré, catégorie, prix recommandé (TND), estimation mensuelle, potentiel de vente
- Points forts / points d'amélioration / recommandations marketing

**Pipeline IA côté backend :**
1. LLaVA (vision) → description précise de l'objet
2. llama3.2 (texte) → analyse commerciale JSON avec prix contraints au marché tunisien

#### Onglet 2 — Tendances Marché (🌍)
- Chargement automatique des tendances actuelles du marché artisanal tunisien
- **3 tendances** avec titre, description et niveau de confiance
- **2 événements culturels** à venir (Ramadan, Aïd, saisons touristiques…)
- Date d'analyse affichée

#### Onglet 3 — Nouvelles Idées (💡)
- **5 suggestions de nouveaux produits** à lancer sur Sougui.TN
- Chaque suggestion : rang, nom, catégorie, description, raison stratégique, prix estimé, estimation mensuelle
- Basé sur les gaps du catalogue actuel et les tendances du marché

**APIs utilisées :**
- `POST /api/ai/analyse-image` (FormData avec champ `image`)
- `GET /api/ai/tendances`
- `GET /api/ai/suggestions`

---

## 6. Service API

Fichier : `src/app/services/api.service.ts`
URL de base : `http://127.0.0.1:5000/api`

```typescript
// KPIs
getKpiSummary(year?: number): Observable<any>
getKpiByMonth(year?: number): Observable<any[]>
getKpiByTypeVente(): Observable<any[]>
getKpiByVille(): Observable<any[]>
getRecommendations(): Observable<any>

// Ventes
getTopProduits(limit = 10, categorie = 'Tout'): Observable<any[]>
getCategories(): Observable<string[]>

// Commandes
getCommandesVolume(year?: number): Observable<any[]>
getDelais(): Observable<any>

// Chatbot NLP→SQL
sendMessage(question: string): Observable<any>
getChatHistory(): Observable<any[]>

// ML Prédictions
getPrediction(periods = 6, method = 'auto', monthsBack = 12): Observable<any>
getTopProductsPrediction(periods = 3, top = 5): Observable<any[]>
getMlStatus(): Observable<any>

// IA Créative — Ollama local
analyseImage(imageFile: File): Observable<any>   // multipart/form-data
getTendances(): Observable<any>
getSuggestions(): Observable<any>
```

---

## 7. Intégration IA locale (Ollama)

**Aucune clé API cloud n'est utilisée.** Tout passe par le backend Flask qui appelle Ollama :

```
Utilisateur (navigateur)
        │  HTTP Angular HttpClient
        ▼
Backend Flask (localhost:5000)
        │  HTTP requests Python
        ▼
Ollama (localhost:11434)
        ├── llava      → analyse d'images (vision)
        └── llama3.2   → texte, JSON, SQL
```

Le frontend ne contacte jamais Ollama directement. La communication se fait **toujours** via le backend Flask, qui gère :
- Le redimensionnement des images (Pillow)
- Le pipeline 2 étapes LLaVA → llama3.2
- L'extraction robuste du JSON (`_extract_json`)
- L'exécution SQL sur le Data Warehouse PostgreSQL

---

## 8. Configuration

Pour changer l'URL du backend (ex : environnement de production) :

Modifier la ligne dans `src/app/services/api.service.ts` :
```typescript
private base = 'http://127.0.0.1:5000/api';  // ← changer ici
```

Pour les environnements Angular, créer `src/environments/environment.ts` :
```typescript
export const environment = {
  production: false,
  apiBase: 'http://127.0.0.1:5000/api'
};
```

---

## Démarrage rapide — Checklist complète

```
□ 1. ollama serve                          (Ollama démarré)
□ 2. ollama list                           (llama3.2 et llava présents)
□ 3. cd sougui_backend && python app.py    (Backend Flask sur :5000)
□ 4. cd sougui_frontend && npm start       (Frontend Angular sur :4200)
□ 5. Ouvrir http://localhost:4200
```

