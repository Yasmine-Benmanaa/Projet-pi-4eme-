# Cahier de Spécifications Techniques
## Projet : Plateforme BI & ML — Sougui.TN
### Version 1.0 | Avril 2026

---

## 0. Présentation du Projet

**Sougui.TN** est une plateforme de Business Intelligence, Machine Learning et Intelligence Décisionnelle destinée à l'analyse, la prévision et l'aide à la décision pour une entreprise e-commerce tunisienne.

### Architecture technique

| Couche | Technologie |
|---|---|
| Frontend | Angular 17 (Standalone Components, TypeScript) |
| Backend | Flask (Python 3.13) — API REST |
| Base de données | PostgreSQL (Data Warehouse en étoile) |
| ML & Data | scikit-learn, statsmodels, pandas, numpy, hijridate |
| IA conversationnelle | LLM via API (génération SQL + réponse NL) |

### Schéma du Data Warehouse

**Tables de faits :**
- `fact_ventes` (pk_vente, fk_date, fk_client, fk_produit, montant_ht, montant_tva, montant_ttc, fk_type_vente)
- `fact_livraison` (pk_livraison, fk_date, fk_client, fk_ville, fk_produit, quantity, total, fk_methode_livraison, fk_mode_paiement)
- `fact_reclamation` (reclamation_pk, fk_client, fk_date, fk_produit, fk_motif, quantite, prix)
- `fact_achat` (pk_achat, fk_fournisseur, fk_date, fk_mode, montantht, tva, montanttva, montanttttc)

**Tables de dimensions :**
- `dim_produit` (id_produit, nom, categorie, prix, en_stock, rating, type, interne_externe)
- `dim_client` (pk_client, codeclient, nom, type, codeville)
- `dim_fournisseur` (pk_fournisseur, fournisseur, categorie, etat)
- `dim_localisation` (id, pays, region, ville, codepostal)
- `dim_temp` (pk_date, date, day, week, month, trimestre, semestre, yearr, monthname)
- `dim_type_vente`, `dim_methode_livraison`, `dim_mode_paiement`, `dim_motif`

---

## 1. Module Business Intelligence (BI)

---

### 1.1 Tableau de Bord Global (Dashboard)

**Objectifs**
- Fournir une vue synthétique et temps-réel de la performance commerciale globale.
- Centraliser les KPI critiques accessibles à la direction.

**Mesures affichées**
- Chiffre d'affaires HT total (`SUM(montant_ht)`)
- Chiffre d'affaires TTC total (`SUM(montant_ttc)`)
- Nombre de ventes (`COUNT(pk_vente)`)
- Nombre de livraisons (`COUNT(pk_livraison)`)
- Nombre de réclamations (`COUNT(reclamation_pk)`)
- Volume total livré (`SUM(quantity)`)

**Formules**
- `CA HT = SUM(fact_ventes.montant_ht)`
- `CA TTC = SUM(fact_ventes.montant_ttc)`
- `TVA = SUM(fact_ventes.montant_tva)`
- `Panier moyen = CA HT / COUNT(pk_vente)`

**KPI et seuils**

| KPI | Rouge | Jaune | Vert |
|---|---|---|---|
| CA HT | < 80% objectif | 80–100% | ≥ 100% |
| Taux de réclamation | > 10% | 5–10% | < 5% |
| Taux de livraison | < 70% | 70–90% | ≥ 90% |

**Décideurs**
- Direction Générale
- Direction Commerciale

**Sources de données**
- `fact_ventes`, `fact_livraison`, `fact_reclamation`

---

### 1.2 Analyse des Ventes (FACT_VENTES)

**Objectifs**
- Analyser la performance commerciale par produit, client, période et type de vente.
- Suivre l'évolution mensuelle et trimestrielle du chiffre d'affaires.
- Identifier les produits les plus générateurs de revenus.

**Mesures stockées**
- `montant_ht` — Chiffre d'affaires hors taxe
- `montant_tva` — Montant de la TVA
- `montant_ttc` — Chiffre d'affaires toutes taxes comprises
- `nb_ventes` — Nombre de transactions

**Formules**
- `CA HT = SUM(montant_ht)`
- `CA TTC = SUM(montant_ttc)`
- `TVA = SUM(montant_tva)`
- `Panier moyen = SUM(montant_ht) / COUNT(pk_vente)`
- `Croissance CA = (CA période N − CA période N-1) / CA période N-1 × 100`

**KPI**
- CA total HT et TTC par période
- Nombre de ventes par produit et par catégorie
- Évolution mensuelle et trimestrielle du CA
- Panier moyen par période
- Répartition par type de vente (`dim_type_vente`)

**Dimensions d'analyse**
- Temporelle : jour, semaine, mois, trimestre, semestre, année
- Produit : nom, catégorie, type (interne/externe)
- Client : code client, type, localisation
- Type de vente

**Décideurs**
- Direction Commerciale
- Direction Générale

**Sources de données**
- `fact_ventes` JOIN `dim_produit`, `dim_client`, `dim_temp`, `dim_type_vente`

---

### 1.3 Analyse des Livraisons (FACT_LIVRAISON)

**Objectifs**
- Suivre les volumes et montants des livraisons par période, produit et zone géographique.
- Analyser la performance logistique par méthode de livraison et mode de paiement.
- Identifier les régions et villes les plus actives.

**Mesures stockées**
- `quantity` — Quantité livrée par ligne
- `total` — Montant total de la livraison
- `nb_livraisons` — Nombre de livraisons

**Formules**
- `Quantité totale livrée = SUM(quantity)`
- `CA livraisons = SUM(total)`
- `Prix unitaire moyen = SUM(total) / SUM(quantity)`
- `Taux de livraison = COUNT(fact_livraison) / COUNT(fact_ventes)`

**KPI**
- Nombre et volume de livraisons par période
- Répartition par méthode de livraison (`dim_methode_livraison`)
- Répartition par mode de paiement (`dim_mode_paiement`)
- Top régions et villes par volume livré (`dim_localisation`)
- Top produits les plus livrés

**Dimensions d'analyse**
- Géographique : pays, région, ville (via `dim_localisation`)
- Temporelle : mois, trimestre, année
- Produit : catégorie, nom
- Méthode de livraison, Mode de paiement

**Décideurs**
- Responsable Logistique
- Direction des Opérations

**Sources de données**
- `fact_livraison` JOIN `dim_produit`, `dim_localisation`, `dim_temp`, `dim_methode_livraison`, `dim_mode_paiement`

---

### 1.4 Analyse des Réclamations (FACT_RECLAMATION)

**Objectifs**
- Quantifier les réclamations par produit, motif et période.
- Identifier les produits à fort taux de réclamation.
- Mesurer l'impact financier des retours (quantité × prix).

**Mesures stockées**
- `nb_reclamations` — Nombre de réclamations (`COUNT(reclamation_pk)`)
- `quantite_retournee` — Quantité concernée (`SUM(quantite)`)
- `valeur_retournee` — Valeur estimée (`SUM(quantite × prix)`)

**Formules**
- `Taux de réclamation = nb_reclamations / nb_ventes × 100`
- `Valeur retournée = SUM(quantite × prix)`

**KPI**
- Nombre de réclamations par produit, par catégorie, par motif
- Taux de réclamation global et par produit
- Top motifs de réclamation (`dim_motif`)
- Évolution temporelle des réclamations

**KPI et seuils**

| KPI | Rouge | Jaune | Vert |
|---|---|---|---|
| Taux réclamation | > 10% | 5–10% | < 5% |

**Décideurs**
- Responsable CRM
- Direction Qualité

**Sources de données**
- `fact_reclamation` JOIN `dim_produit`, `dim_client`, `dim_temp`, `dim_motif`

---

### 1.5 Analyse des Achats Fournisseurs (FACT_ACHAT)

**Objectifs**
- Suivre les dépenses fournisseurs par période et par catégorie.
- Contrôler les montants HT, TVA et TTC des achats.
- Identifier les fournisseurs les plus sollicités.

**Mesures stockées**
- `montantht` — Montant des achats HT
- `montanttva` — TVA sur achats
- `montanttttc` — Montant TTC des achats

**Formules**
- `Total achats HT = SUM(montantht)`
- `Total TVA = SUM(montanttva)`
- `Total TTC = SUM(montanttttc)`

**KPI**
- Volume d'achats par fournisseur et par période
- Répartition par catégorie de fournisseur
- Top fournisseurs par montant HT
- Évolution mensuelle des dépenses d'achat

**Décideurs**
- Direction Financière
- Direction des Achats

**Sources de données**
- `fact_achat` JOIN `dim_fournisseur`, `dim_temp`, `dim_mode_paiement`

---

## 2. Module Machine Learning (ML)

---

### 2.1 Prédiction de la Demande par Produit

**Objectif**
Prévoir les volumes de vente futurs (quantités livrées) par produit afin d'anticiper les besoins logistiques, commerciaux et financiers.

**Variables d'entrée (features)**

| Feature | Source | Description |
|---|---|---|
| Historique quantités | `fact_livraison.quantity` | Séries temporelles mensuelles |
| CA par période | `fact_livraison.total` | Chiffre d'affaires agrégé |
| Mois (sin/cos) | `dim_temp.month` | Encodage cyclique de la saisonnalité |
| Trimestre | `dim_temp.trimestre` | Saisonnalité trimestrielle |
| Année | `dim_temp.yearr` | Tendance long terme |
| Catégorie produit | `dim_produit.categorie` | Encodage catégoriel |
| Zone géographique | `dim_localisation.region` | Région dominante du produit |
| Lag features | Calculées | qty_lag1, qty_lag2, qty_lag3 |
| Moyennes mobiles | Calculées | MA sur 3 et 6 mois |

**Variable cible**
- `quantite_livree_future` — Quantité mensuelle prévue par produit

**Modèles implémentés**

| Modèle | Bibliothèque | Type |
|---|---|---|
| Régression Linéaire | scikit-learn | Supervisé |
| Random Forest Regressor | scikit-learn | Supervisé (ensemble) |
| ARIMA(1,1,1) | statsmodels | Série temporelle |

**Sélection automatique du modèle**
- Les 3 modèles sont entraînés sur 80% de l'historique, évalués sur 20%
- Le modèle avec le RMSE le plus faible est retenu automatiquement
- Résultat unique retourné à l'utilisateur (pas de comparaison technique exposée)

**Métriques d'évaluation**
- RMSE (Root Mean Square Error) — critère de sélection principal
- MAE (Mean Absolute Error)
- R² (coefficient de détermination) — pour Régression Linéaire et Random Forest

**Outputs métier**
- Quantités prévues mois par mois
- Tendance globale (Hausse / Stable / Baisse) en %
- Pic de demande prévu (mois + quantité)
- Creux de demande prévu (mois + quantité)
- Stock de sécurité recommandé (pic mensuel × 1.2)
- CA estimé sur la période (prix moyen unitaire × total prévu)
- Mois conseillé pour l'approvisionnement
- Conseil en langage naturel

**Endpoint**
- `GET /api/demand/products` — Liste des produits avec historique
- `GET /api/demand/predict?pid={id}&periods={n}` — Prévision pour 1 à 12 mois

**Décideurs**
- Responsable Logistique
- Responsable Achats
- Direction Commerciale

---

### 2.2 Calendrier Promotionnel — Segmentation KMeans

**Objectif**
Segmenter automatiquement les mois de l'année en saisons commerciales afin d'optimiser les campagnes promotionnelles.

**Variables d'entrée**

| Feature | Source | Description |
|---|---|---|
| CA HT mensuel | `fact_ventes` | Agrégation mensuelle |
| Mois (sin/cos) | Calculé | Encodage cyclique |
| Trimestre | `dim_temp.trimestre` | Saisonnalité |

**Modèle**
- **KMeans clustering** (meilleur score de silhouette parmi KMeans et Agglomerative)
- Nombre de clusters : 4 (Haute Saison, Événement Spécial, Saison Normale, Basse Saison)

**Segments identifiés**

| Segment | Couleur | Recommandation |
|---|---|---|
| 🔥 Haute Saison | Rouge | Maximiser les stocks et les prix |
| 🎉 Événement Spécial | Orange | Promotions ciblées (Ramadan, Aïd) |
| 📅 Saison Normale | Bleu | Opérations standard |
| 🧊 Basse Saison | Gris | Réduire stocks, préparer réassort |

**Intégration Calendrier Hijri**
- Calcul automatique des 5 fêtes islamiques pour chaque année présente en base
- Conversion Hijri → Grégorien via la bibliothèque `hijridate`
- Fêtes intégrées : Nouvel An Hijri, Mawlid Ennabawi, Début Ramadan, Aïd al-Fitr, Aïd al-Adha
- Affichage dans le calendrier avec date Hijri exacte (ex: `01/09/1446H`)

**Endpoint**
- `GET /api/ml/calendrier-promo`

**Décideurs**
- Responsable Marketing
- Direction Commerciale

---

### 2.3 Alertes Rupture de Stock — Isolation Forest

**Objectif**
Détecter automatiquement les produits à risque élevé de rupture de stock, sans nécessiter de labels (apprentissage non supervisé).

**Variables d'entrée**

| Feature | Source |
|---|---|
| CA total par produit | `fact_ventes` |
| Nombre de ventes | `COUNT(pk_vente)` |
| Stock moyen | `dim_produit.en_stock` |
| Prix moyen | `dim_produit.prix` |
| Rating moyen | `dim_produit.rating` |
| Nombre de réclamations | `fact_reclamation` |

**Modèle**
- **Isolation Forest** (détection d'anomalies non supervisée)
- Score de risque normalisé entre 0 et 100
- Entraîné dans le notebook, rechargé en production via fichier `.pkl`
- Mode live disponible : ré-exécution sur données fraîches

**Niveaux d'alerte**

| Niveau | Score | Badge |
|---|---|---|
| 🔴 URGENT | ≥ 75 | Rupture imminente |
| 🟠 PRIORITAIRE | 50–75 | Risque élevé |
| 🟡 À SURVEILLER | 25–50 | Risque modéré |
| 🟢 OK | < 25 | Situation normale |

**Endpoint**
- `GET /api/ml/rupture-alertes`
- `GET /api/ml/rupture-alertes?live=true` (recalcul temps réel)

**Décideurs**
- Responsable Logistique
- Responsable Achats

---

### 2.4 Classification Risque de Rupture — XGBoost

**Objectif**
Classifier chaque produit en catégories de risque de rupture avec un modèle supervisé à haute précision.

**Variables d'entrée**
- Identiques à la section 2.3 (Isolation Forest)

**Modèle**
- **XGBoost Classifier** — meilleur F1-score et AUC parmi Logistic Regression, Random Forest, XGBoost, SVM
- Entraîné et exporté dans le notebook, chargé via `.pkl` en production

**Métriques (notebook)**
- F1-score macro
- AUC-ROC

**Endpoint**
- `GET /api/ml/rupture-classify`

**Décideurs**
- Responsable Logistique
- Direction des Opérations

---

## 3. Module Décisionnel (Outils Décisionnels)

---

### 3.1 Score de Santé Commerciale Global

**Objectif**
Mesurer la performance commerciale globale sur une fenêtre glissante de 3 mois sous forme d'un score composite 0–100, en comparant la période actuelle à la période précédente.

**Fenêtre d'analyse**
- Période actuelle : les 3 derniers mois calendaires (mois courant inclus)
- Période précédente : les 3 mois qui précèdent
- Mois sans données : prédits automatiquement par moyenne mobile des 6 derniers mois connus

**Sous-indicateurs**

| Indicateur | Poids max | Source de calcul |
|---|---|---|
| Croissance CA | 34 pts | Variation CA période actuelle vs précédente |
| Taux de réclamation | 32 pts | `nb_reclamations / nb_ventes × 100` |
| Croissance panier moyen | 34 pts | Variation panier moyen actuel vs précédent |

**Barème de scoring — Croissance (CA et panier)**

| Croissance | Points |
|---|---|
| > +10% | 34 |
| > 0% | 24 |
| > −10% | 12 |
| ≤ −10% | 0 |

**Barème de scoring — Taux de réclamation**

| Taux | Points |
|---|---|
| < 2% | 32 |
| 2–5% | 22 |
| 5–10% | 10 |
| > 10% | 0 |

**Statuts globaux**

| Score | Statut | Couleur |
|---|---|---|
| ≥ 75 | EXCELLENT | Vert |
| 50–74 | BON | Bleu |
| 25–49 | MODÉRÉ | Jaune |
| < 25 | CRITIQUE | Rouge |

**Endpoint**
- `GET /api/decisional/sante`

**Décideurs**
- Direction Générale
- Direction Commerciale

---

### 3.2 Prévision Réapprovisionnement ARIMA

**Objectif**
Fournir un plan de réapprovisionnement mensuel par produit et par catégorie, basé sur la prévision du CA via un modèle ARIMA.

**Modèle**
- **ARIMA(2,1,1)** sur les séries temporelles de CA mensuel
- Données d'entrée : `fact_ventes` agrégé par mois (12 derniers mois)
- Intervalle de confiance 95% inclus dans la réponse

**Outputs**
- Prévisions de CA pour N périodes futures (1 à 12 mois)
- Intervalles de confiance (borne inférieure / supérieure)
- Plan de réapprovisionnement filtrable par catégorie de produit
- Tableau détaillé produit par produit avec quantité conseillée, stock actuel, score d'urgence

**Filtres disponibles**
- Par catégorie de produit
- Par niveau d'alerte (URGENT / PRIORITAIRE / À SURVEILLER)

**Endpoint**
- `GET /api/prediction/forecast?periods={n}`
- `GET /api/prediction/reappro?cat={categorie}&periods={n}`

**Décideurs**
- Responsable Logistique
- Responsable Achats

---

### 3.3 Simulateur What-If — Élasticité-Prix

**Objectif**
Simuler l'impact d'une variation de prix sur le chiffre d'affaires en tenant compte de l'élasticité-prix de la demande.

**Paramètres d'entrée**
- Catégorie de produit (sélection parmi les catégories disponibles)
- Variation de prix en % (de −50% à +50%)

**Modèle économique**
- Formule : `CA_nouveau = CA_actuel × (1 + ε × Δp%) × (1 + Δp%)`
- `ε` = élasticité-prix (toujours ≤ 0 pour les biens normaux)
- Élasticité calculée par régression log-log depuis `fact_livraison` (si données suffisantes)
- Fallback : table d'élasticité sectorielle si corrélation non négative (spurieuse)

**Table d'élasticité par défaut**

| Catégorie | Élasticité |
|---|---|
| Bijoux | −1.2 (élastique) |
| Céramiques | −0.9 (peu élastique) |
| Textiles | −0.7 (peu élastique) |
| Shop | −1.0 (neutre) |
| Maroquinerie | −0.8 (peu élastique) |

**Outputs**
- Signal : 🟢 Favorable / 🔴 Défavorable
- Impact CA estimé (valeur et %)
- Impact volume (variation de demande estimée %)
- Marge avant / après (hypothèse marge brute 20%)
- Recommandation contextuelle selon la combinaison (sens de la variation × élasticité)
- Source de l'élasticité (données réelles ou table standard)

**Recommandations contextualisées**

| Variation | Élasticité | Résultat | Conseil |
|---|---|---|---|
| ↑ Prix | \|ε\| < 1 | CA ↑ possible | Attention à la fidélisation client |
| ↑ Prix | \|ε\| > 1 | CA ↓ | Éviter l'augmentation ou cibler premium |
| ↓ Prix | \|ε\| > 1 | CA ↑ possible | Le volume compense la baisse unitaire |
| ↓ Prix | \|ε\| < 1 | CA ↓ | Préférer une promo limitée dans le temps |

**Endpoint**
- `GET /api/decisional/whatif?categorie={cat}&variation_prix_pct={v}`

**Décideurs**
- Direction Commerciale
- Direction Marketing

---

## 4. Module Intelligence Décisionnelle — Chatbot BI

---

### 4.1 Assistant Décisionnel Intelligent (Chatbot BI)

**Objectif**
Permettre à tout décideur d'interroger le Data Warehouse en langage naturel (français ou anglais), sans connaissances SQL, et d'obtenir des réponses structurées avec interprétation et recommandation.

**Fonctionnement technique**

```
Utilisateur → Question NL
           → Interprétation par LLM (system prompt + schéma DW)
           → Génération automatique de requête SQL (PostgreSQL)
           → Exécution sur le Data Warehouse
           → Calcul des KPI concernés
           → Réponse structurée : Valeur + Interprétation + Recommandation
```

**Schéma injecté dans le prompt système**
- Toutes les tables de faits et dimensions avec leurs colonnes exactes
- Définitions des KPI (CA HT, CA TTC, TVA, panier moyen)
- Règles de jointures
- Syntaxe PostgreSQL uniquement

**Capacités analytiques**

| Capacité | Description |
|---|---|
| Agrégations dynamiques | SUM, AVG, COUNT, MIN, MAX |
| Filtrage temporel | Par mois, trimestre, année |
| Filtrage produit | Par nom, catégorie, type |
| Filtrage géographique | Par région, ville |
| Comparaison N vs N-1 | Évolution périodique |
| Détection seuils | Alerte si KPI dépasse un seuil |
| Réponse multilingue | Français et anglais |

**Exemples de questions supportées**
- *"Quel est le CA total du premier trimestre 2025 ?"*
- *"Quels sont les 5 produits les plus vendus cette année ?"*
- *"Combien de réclamations ont été enregistrées en mars 2025 ?"*
- *"Quel est le panier moyen par région ?"*
- *"Quelle catégorie génère le plus de chiffre d'affaires ?"*
- *"Y a-t-il des fournisseurs dont les achats dépassent 50 000 TND ?"*

**Structure de réponse**
```json
{
  "sql": "SELECT ... FROM ...",
  "resultat": [...],
  "valeur_principale": "142 500 TND",
  "interpretation": "Le CA HT du T1 2025 s'élève à 142 500 TND.",
  "recommandation": "En hausse de 12% par rapport à T1 2024. Maintenir la dynamique."
}
```

**Endpoint**
- `POST /api/chatbot/ask` `{ "question": "..." }`

**Décideurs**
- Direction Générale
- Direction Commerciale
- Responsable CRM
- Tout utilisateur métier

---

## 5. Architecture des API REST

### Récapitulatif des endpoints

| Module | Méthode | Endpoint | Description |
|---|---|---|---|
| Dashboard | GET | `/api/dashboard/kpis` | KPI globaux |
| Ventes | GET | `/api/intelligence/*` | Analyses ventes |
| Prédiction | GET | `/api/prediction/forecast` | Prévision CA ARIMA |
| Prédiction | GET | `/api/prediction/reappro` | Plan réappro |
| ML Ventes | GET | `/api/ml/rupture-alertes` | Alertes stock |
| ML Ventes | GET | `/api/ml/rupture-classify` | Classification XGBoost |
| ML Ventes | GET | `/api/ml/calendrier-promo` | Calendrier KMeans + Hijri |
| Décisionnel | GET | `/api/decisional/sante` | Score santé commerciale |
| Décisionnel | GET | `/api/decisional/whatif` | Simulateur élasticité |
| Demande | GET | `/api/demand/products` | Liste produits |
| Demande | GET | `/api/demand/predict` | Prévision demande par produit |
| Chatbot | POST | `/api/chatbot/ask` | Assistant NL → SQL |

---

## 6. Acteurs et Droits d'Accès

| Profil | Modules accessibles |
|---|---|
| Direction Générale | Dashboard, Décisionnel, Chatbot |
| Direction Commerciale | Dashboard, Ventes, Décisionnel, Chatbot |
| Responsable Logistique | Réappro, Alertes rupture, Prédiction demande |
| Responsable CRM | Réclamations, Chatbot |
| Direction Financière | Achats, Dashboard financier |
| Responsable Marketing | Calendrier promotionnel, What-If |
| Data Analyst | Tous les modules |

---

*Document généré automatiquement depuis le code source du projet Sougui.TN — Avril 2026*
