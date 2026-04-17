import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private base = 'http://127.0.0.1:5000/api';

  constructor(private http: HttpClient) {}

  // ── KPIs ──────────────────────────────────────────────────────────────────
  getKpiSummary(year?: number): Observable<any> {
    const params = year ? `?year=${year}` : '';
    return this.http.get(`${this.base}/kpis/summary${params}`);
  }
  getKpiByMonth(year?: number): Observable<any[]> {
    const params = year ? `?year=${year}` : '';
    return this.http.get<any[]>(`${this.base}/kpis/by-month${params}`);
  }
  getKpiByTypeVente(): Observable<any[]> {
    return this.http.get<any[]>(`${this.base}/kpis/by-type-vente`);
  }
  getKpiByVille(): Observable<any[]> {
    return this.http.get<any[]>(`${this.base}/kpis/by-ville`);
  }
  getRecommendations(): Observable<any> {
    return this.http.get(`${this.base}/kpis/recommendations`);
  }

  // ── Ventes ────────────────────────────────────────────────────────────────
  getTopProduits(limit = 10, categorie = 'Tout'): Observable<any[]> {
    return this.http.get<any[]>(
      `${this.base}/ventes/top-produits?limit=${limit}&categorie=${categorie}`
    );
  }
  getCategories(): Observable<string[]> {
    return this.http.get<string[]>(`${this.base}/ventes/categories`);
  }

  // ── Commandes ─────────────────────────────────────────────────────────────
  getCommandesVolume(year?: number): Observable<any[]> {
    const params = year ? `?year=${year}` : '';
    return this.http.get<any[]>(`${this.base}/commandes/volume${params}`);
  }
  getDelais(): Observable<any> {
    return this.http.get(`${this.base}/commandes/delais`);
  }

  // ── Chatbot SQL ───────────────────────────────────────────────────────────
  sendMessage(question: string): Observable<any> {
    return this.http.post(`${this.base}/chat/message`, { question });
  }
  getChatHistory(): Observable<any[]> {
    return this.http.get<any[]>(`${this.base}/chat/history`);
  }

  // ── ML Predictions ────────────────────────────────────────────────────────
  getPrediction(periods = 6, method = 'auto', monthsBack = 12): Observable<any> {
    return this.http.get(
      `${this.base}/ml/predict/ventes?periods=${periods}&method=${method}&months_back=${monthsBack}`
    );
  }
  getTopProductsPrediction(periods = 3, top = 5): Observable<any[]> {
    return this.http.get<any[]>(
      `${this.base}/ml/predict/top-produits?periods=${periods}&top=${top}`
    );
  }
  getMlStatus(): Observable<any> {
    return this.http.get(`${this.base}/ml/status`);
  }

  // ── IA Créative (nouveaux) ────────────────────────────────────────────────

  /** Upload une image produit et reçoit un score + analyse complète */
  analyseImage(imageFile: File, nomProduit?: string): Observable<any> {
    const form = new FormData();
    form.append('image', imageFile);
    if (nomProduit && nomProduit.trim()) {
      form.append('nom_produit', nomProduit.trim());
    }
    return this.http.post(`${this.base}/ai/analyse-image`, form);
  }

  /** Tendances marché tunisien (llama3.2 via Ollama) */
  getTendances(): Observable<any> {
    return this.http.get(`${this.base}/ai/tendances`);
  }

  /** Top 5 suggestions de nouveaux produits à lancer */
  getSuggestions(): Observable<any> {
    return this.http.get(`${this.base}/ai/suggestions`);
  }

  // ── ML Ventes (Notebook) ──────────────────────────────────────────────────

  /** Score de risque rupture (Isolation Forest) — live=true pour recalcul DB */
  getRuptureAlertes(live = false): Observable<any> {
    return this.http.get(`${this.base}/ml/rupture/alertes?live=${live}`);
  }

  /** Classification XGBoost — probabilité de rupture par produit */
  getRuptureClassify(): Observable<any> {
    return this.http.get(`${this.base}/ml/rupture/classify`);
  }

  /** Calendrier promotionnel KMeans — saisons et recommandations */
  getCalendrierPromo(): Observable<any> {
    return this.http.get(`${this.base}/ml/promo/calendrier`);
  }

  /** Objectifs notebook Livraison + meilleurs modèles appliqués */
  getLivraisonObjectifs(): Observable<any> {
    return this.http.get(`${this.base}/ml/livraison/objectifs`);
  }

  /** Détection des anomalies dans les commandes, factures ou transactions financières */
  getLivraisonAnomalies(): Observable<any> {
    return this.http.get(`${this.base}/ml/livraison/anomalies`);
  }

  /** Optimisation des flux financiers : CA par mode paiement, régularité, alertes TVA */
  getLivraisonFluxFinanciers(): Observable<any> {
    return this.http.get(`${this.base}/ml/livraison/flux`);
  }

  /** Gestion logistique & financière : ruptures de stock, délais, virements fournisseurs */
  getLivraisonLogistiqueFinanciere(): Observable<any> {
    return this.http.get(`${this.base}/ml/livraison/logistique`);
  }

  // ── Décisionnel Avancé ────────────────────────────────────────────────────

  /** Score de Santé Commerciale Global (0–100) + sous-indicateurs */
  getSanteCommerciale(): Observable<any> {
    return this.http.get(`${this.base}/decisional/sante`);
  }

  /** Prévision ARIMA par produit + plan de réapprovisionnement */
  getForecastReappro(top = 25): Observable<any> {
    return this.http.get(`${this.base}/decisional/reappro?top=${top}`);
  }

  // ── Prédiction Demande par Produit ───────────────────────────────────────

  /** Liste des produits avec historique de livraisons */
  getDemandProducts(): Observable<any[]> {
    return this.http.get<any[]>(`${this.base}/demand/products`);
  }

  /** Prévision de demande — meilleur modèle sélectionné automatiquement */
  predictDemand(pid: number, periods = 6): Observable<any> {
    return this.http.get(`${this.base}/demand/predict?pid=${pid}&periods=${periods}`);
  }

  /** Simulateur "Et Si ?" — élasticité-prix */
  simulateWhatIf(categorie: string, variationPrixPct: number, periods = 3): Observable<any> {
    return this.http.post(`${this.base}/decisional/whatif`, {
      categorie,
      variation_prix_pct: variationPrixPct,
      periods,
    });
  }
  // ── ML Livraison — nouveaux objectifs ─────────────────────────────────────

getLivraisonSegmentation(): Observable<any> {
  return this.http.get(`${this.base}/ml/livraison/segmentation`);
}
getLivraisonPrevision(periods = 6): Observable<any> {
  return this.http.get(`${this.base}/ml/livraison/prevision-commandes?periods=${periods}`);
}
getLivraisonPredictionMontant(): Observable<any> {
  return this.http.get(`${this.base}/ml/livraison/prediction-montant`);
}
getLivraisonScoreRisque(): Observable<any> {
  return this.http.get(`${this.base}/ml/livraison/score-risque`);
}
getLivraisonPackaging(): Observable<any> {
  return this.http.get(`${this.base}/ml/livraison/packaging`);
}
getLivraisonGeospatial(): Observable<any> {
  return this.http.get(`${this.base}/ml/livraison/geospatial`);
}
}