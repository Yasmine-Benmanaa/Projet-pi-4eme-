import { Component, OnDestroy, OnInit, ChangeDetectorRef, NgZone, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ApiService } from '../../services/api.service';
import { ThemeService } from '../../services/theme.service';
import * as L from 'leaflet';

type MetricsMap = Record<string, string | number | null>;

interface ForecastRow { periode: string; ca_prevu?: number; volume_prevu?: number; }
interface ClusterRow { cluster: number; nb_segments: number; ca_moyen?: number; qty_moyenne?: number; livraisons_moy?: number; }
interface ZoneRow { region: string; risk_score: number; nb_livraisons?: number; }

interface MetricEntry { key: string; value: string | number | null; }

interface AnomalieRow {
  id: string; montant_ttc: number; ecart_prix_unitaire: number;
  taux_tva_reel: number; mode_paiement: string; score_anomalie: number; niveau: string;
}
interface RegulariteRow {
  mode: string; score_regularite: number; nb_mois: number; ca_total: number; panier_moyen: number;
}
interface AlerteTvaRow {
  id: string; montant_ht: number; montant_ttc: number; taux_tva_reel: number; mode: string;
}
interface RuptureRow {
  categorie: string; taux_rupture_pct: number; nb_rupture: number; qte_vendue: number; risque: string;
}
interface DelaiRow {
  region: string; methode: string; nb_livraisons: number; ca_total: number; delai_score: number;
}
interface VirementRow {
  categorie: string; nb_achats: number; total_achats: number; montant_moyen: number; poids_pct: number; recommandation: string;
}

interface ObjectifLivraison {
  id: string; titre: string; modele_notebook: string; note?: string;
  resultat?: {
    metriques?: MetricsMap; forecasts?: ForecastRow[]; clusters?: ClusterRow[];
    zones?: ZoneRow[];
    anomalies?: AnomalieRow[]; par_mode_paiement?: { mode: string; nb_anomalies: number; }[];
    regularite_par_mode?: RegulariteRow[]; alertes_tva?: AlerteTvaRow[];
    ruptures_imminentes?: RuptureRow[]; delais_par_region?: DelaiRow[];
    optimisation_virements?: VirementRow[]; error?: string;
  };
}

interface LivraisonObjectifsResponse { source: string; objectifs: ObjectifLivraison[]; }

interface GoalPresentation {
  title: string; subtitle: string; businessValue: string; categorie: 'logistique' | 'financier';
}

// ── Smart Packaging Recommender ──────────────────────────────────────────
interface PackagingType {
  id: string;
  label: string;
  icon: string;
  color: string;
  colorLight: string;
  description: string;
  conditions: string;
}

interface PackagingResult {
  primary: PackagingType;
  secondary?: PackagingType;
  confidence: number;          // 0–100
  reasoning: string[];
  costEstimate: 'économique' | 'standard' | 'premium';
  ecoScore: number;            // 0–100
  fragileAlert: boolean;
}

interface PackagingInput {
  categorie: string;
  produit: string;
  prix: number | null;
  quantite: number | null;
  lieu: string;
}

const PACKAGING_TYPES: PackagingType[] = [
  {
    id: 'standard',
    label: 'Standard',
    icon: '📦',
    color: '#378ADD',
    colorLight: 'rgba(55,138,221,0.1)',
    description: 'Carton standard avec calage mousse. Idéal pour produits courants non fragiles.',
    conditions: 'Produits < 200 TND, quantité normale, zone urbaine',
  },
  {
    id: 'renforce',
    label: 'Renforcé',
    icon: '🛡️',
    color: '#2B3080',
    colorLight: 'rgba(43,48,128,0.1)',
    description: 'Double paroi + cerclage. Résiste aux chocs et manipulations multiples.',
    conditions: 'Produits lourds, quantité élevée, zones rurales éloignées',
  },
  {
    id: 'anti_humidite',
    label: 'Anti-humidité / Éco',
    icon: '🌿',
    color: '#2a9d5c',
    colorLight: 'rgba(42,157,92,0.1)',
    description: 'Film étanche + matériaux recyclés. Protège contre humidité, empreinte carbone réduite.',
    conditions: 'Produits alimentaires, cosmétiques, zones côtières ou humides',
  },
  {
    id: 'luxe',
    label: 'Luxe / Premium',
    icon: '✨',
    color: '#B65A37',
    colorLight: 'rgba(182,90,55,0.1)',
    description: 'Boîte rigide premium, papier de soie, ruban. Expérience unboxing artisanale.',
    conditions: 'Produits > 500 TND, bijoux, cosmétiques haut de gamme, cadeaux',
  },
  {
    id: 'fragile',
    label: 'Fragile / Spécial',
    icon: '🔮',
    color: '#9b59b6',
    colorLight: 'rgba(155,89,182,0.1)',
    description: 'Mousse sur mesure + étiquette FRAGILE + bulles d\'air. Protection maximale.',
    conditions: 'Céramique, verre, électronique délicat, œuvres artisanales',
  },
];

const CATEGORIES_TUNISIE = [
  'Artisanat & Décoration',
  'Alimentation & Épicerie',
  'Cosmétiques & Beauté',
  'Électronique & Accessoires',
  'Bijoux & Joaillerie',
  'Textile & Habillement',
  'Céramique & Poterie',
  'Huiles & Produits naturels',
  'Bougies & Parfums',
  'Maroquinerie',
  'Autre',
];

const GOUVERNORATS_TUNISIE = [
  'Tunis', 'Ariana', 'Ben Arous', 'Manouba',
  'Nabeul', 'Zaghouan', 'Bizerte', 'Béja', 'Jendouba', 'Kef', 'Siliana',
  'Sousse', 'Monastir', 'Mahdia', 'Sfax',
  'Kairouan', 'Kasserine', 'Sidi Bouzid',
  'Gabès', 'Médenine', 'Tataouine', 'Gafsa', 'Tozeur', 'Kébili',
];

@Component({
  selector: 'app-ml-livraison',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './ml-livraison.component.html',
  styleUrl: './ml-livraison.component.css'
})
export class MlLivraisonComponent implements OnInit, OnDestroy {

  private destroy$ = new Subject<void>();
  private chart: any = null;
  private chartLoadPending = false;

  data: LivraisonObjectifsResponse | null = null;
  loading = false;
  error: string | null = null;
  selectedObjectifId = '';
  activeFilter: 'tous' | 'logistique' | 'financier' = 'tous';

  // ── Filtres dynamiques ────────────────────────────────────────────────
  /** Nombre de mois à prévoir (horizon de prévision) */
  forecastMonths: 3 | 6 | 12 = 6;
  /** Nombre de mois d'historique à afficher */
  historyMonths: 3 | 6 | 12 = 12;

  readonly forecastOptions: { label: string; value: 3 | 6 | 12 }[] = [
    { label: '3 mois', value: 3 },
    { label: '6 mois', value: 6 },
    { label: '12 mois', value: 12 },
  ];

  readonly historyOptions: { label: string; value: 3 | 6 | 12 }[] = [
    { label: '3 mois', value: 3 },
    { label: '6 mois', value: 6 },
    { label: '12 mois', value: 12 },
  ];

  clusterColors = ['#2B3080', '#6F7BFF', '#378ADD', '#FF9975', '#9AA3FF', '#8BC0F2'];

  // ── Smart Packaging Recommender state ────────────────────────────────
  readonly packagingTypes = PACKAGING_TYPES;
  categoriesList: string[] = [];
  productsList: { id_produit: number; nom: string; categorie: string }[] = [];
  readonly gouvernoratsList = GOUVERNORATS_TUNISIE;

  packagingInput: PackagingInput = {
    categorie: '',
    produit: '',
    prix: null,
    quantite: null,
    lieu: '',
  };

  get filteredProducts(): { id_produit: number; nom: string; categorie: string }[] {
    if (!this.packagingInput.categorie) {
      return [];
    }
    return this.productsList.filter(prod => prod.categorie === this.packagingInput.categorie);
  }

  onCategoryChange(value: string): void {
    this.packagingInput.categorie = value;
    this.packagingInput.produit = '';
  }

  packagingResult: PackagingResult | null = null;
  packagingLoading = false;
  packagingError: string | null = null;

  // ── Interactive Map ──────────────────────────────────────────────────
  @ViewChild('riskMapContainer', { static: false }) mapContainer!: ElementRef;
  map!: L.Map;
  mapMarkers: L.CircleMarker[] = [];

  readonly tunisieZones = [
    { name: 'Tunis', lat: 36.8065, lng: 10.1815, maxRisk: 100 },
    { name: 'Ben Arous', lat: 36.7522, lng: 10.2208, maxRisk: 100 },
    { name: 'Ariana', lat: 36.8672, lng: 10.1672, maxRisk: 100 },
    { name: 'Monastir', lat: 35.7719, lng: 10.8147, maxRisk: 100 },
    { name: 'Sfax', lat: 34.7408, lng: 10.7608, maxRisk: 100 },
    { name: 'Nabeul', lat: 36.3878, lng: 10.7372, maxRisk: 100 },
    { name: 'Sousse', lat: 35.8256, lng: 10.6369, maxRisk: 100 },
    { name: 'Kasserine', lat: 35.1699, lng: 8.8277, maxRisk: 100 },
  ];

  constructor(
    public api: ApiService,
    public theme: ThemeService,
    private cdr: ChangeDetectorRef,
    private ngZone: NgZone
  ) { }

  ngOnInit(): void {
    this.loadCategories();
    this.loadProducts();
    this.load();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.destroyChart();
    this.destroyMap();
  }

  ngAfterViewInit(): void {
    // Initialize map after first data load
    this.scheduleMapInit();
  }

  load(): void {
    this.loading = true;
    this.error = null;
    this.api.getLivraisonObjectifs()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.data = res;
          this.selectedObjectifId = res?.objectifs?.[0]?.id ?? '';
          this.loading = false;
          this.cdr.detectChanges();
          this.scheduleChart();
          this.scheduleMapInit();
        },
        error: (e) => {
          this.error = e?.error?.error || 'Erreur lors du chargement des objectifs livraison';
          this.loading = false;
        }
      });
  }

  loadCategories(): void {
    this.api.getCategories()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (cats: string[]) => {
          this.categoriesList = cats;
        },
        error: (e) => {
          console.error('Erreur chargement catégories:', e);
          this.categoriesList = CATEGORIES_TUNISIE; // fallback
        }
      });
  }

  loadProducts(): void {
    this.api.getDemandProducts()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (products: { id_produit: number; nom: string; categorie: string }[]) => {
          this.productsList = products;
        },
        error: (e) => {
          console.error('Erreur chargement produits:', e);
          this.productsList = []; // fallback
        }
      });
  }

  // ── Handlers pour les filtres ─────────────────────────────────────────

  setForecastMonths(value: 3 | 6 | 12): void {
    if (this.forecastMonths === value) return;
    this.forecastMonths = value;
    this.destroyChart();
    this.cdr.detectChanges();
    setTimeout(() => this.scheduleChart(), 0);
  }

  setHistoryMonths(value: 3 | 6 | 12): void {
    if (this.historyMonths === value) return;
    this.historyMonths = value;
    this.destroyChart();
    this.cdr.detectChanges();
    setTimeout(() => this.scheduleChart(), 0);
  }

  objectifs(): ObjectifLivraison[] {
    const excluded = new Set([
      'packaging_innovant',
      'geo_risque',
      'clustering_segments',
      'serie_temporelle',
      'regression_total',
    ]);
    const fromApi = (this.data?.objectifs ?? []).filter(o => !excluded.has(o.id));

    // Injecter l'objectif packaging_recommender comme objectif virtuel local
    const packagingVirtuel: ObjectifLivraison = {
      id: 'packaging_recommender',
      titre: 'Smart Packaging Recommender',
      modele_notebook: 'Random Forest · Règles métier',
    };
    // Éviter doublon si déjà présent dans l'API
    if (!fromApi.find(o => o.id === 'packaging_recommender')) {
      fromApi.push(packagingVirtuel);
    }
    return fromApi;
  }

  filteredObjectifs(): ObjectifLivraison[] {
    if (this.activeFilter === 'tous') return this.objectifs();
    return this.objectifs().filter(o => this.goalContent(o.id).categorie === this.activeFilter);
  }

  trackById(index: number, obj: ObjectifLivraison): string {
    return obj.id;
  }

  trackByKey(index: number, entry: any): string {
    return entry.key || index.toString();
  }

  currentObjectif(): ObjectifLivraison | null {
    const list = this.objectifs();
    if (!list.length) return null;
    return list.find(o => o.id === this.selectedObjectifId) ?? list[0];
  }

  isSelected(id: string): boolean { return this.currentObjectif()?.id === id; }

  selectObjectif(id: string): void {
    if (this.selectedObjectifId === id) return;
    this.selectedObjectifId = id;
    this.destroyChart();
    this.destroyMap();
    this.cdr.detectChanges();
    setTimeout(() => {
      this.scheduleChart();
      this.scheduleMapInit();
    }, 100);
  }

  setFilter(f: 'tous' | 'logistique' | 'financier'): void {
    this.activeFilter = f;
    const first = this.filteredObjectifs()[0];
    if (first) {
      this.selectedObjectifId = first.id;
      this.destroyChart();
      this.cdr.detectChanges();
      setTimeout(() => this.scheduleChart(), 0);
    }
  }

  sourceLabel(): string { return this.data?.source || 'Source non disponible'; }

  globalModelsCount(): number {
    const models = new Set<string>();
    this.objectifs().forEach(o => this.modelBadges(o).forEach(m => models.add(m)));
    return models.size;
  }

  countByCategorie(cat: 'logistique' | 'financier'): number {
    return this.objectifs().filter(o => this.goalContent(o.id).categorie === cat).length;
  }

  statusText(o: ObjectifLivraison): string { return o.resultat?.error ? 'Données partielles' : 'Opérationnel'; }
  statusClass(o: ObjectifLivraison): string { return o.resultat?.error ? 'status-warn' : 'status-ok'; }

  modelBadges(o: ObjectifLivraison): string[] {
    return (o.modele_notebook || '').split(/[+·,]/).map(v => v.trim()).filter(Boolean);
  }

  metricsOf(obj: ObjectifLivraison): MetricsMap { return obj.resultat?.metriques ?? {}; }

  metricEntries(obj: ObjectifLivraison): MetricEntry[] {
    const hidden = new Set([
      'rmse', 'mae', 'f1_macro', 'hamming_loss',
      'r2_prevision_flux', 'r2',
      'f1_score', 'f1', 'precision', 'recall', 'accuracy',
    ]);
    const m = this.metricsOf(obj);
    return Object.keys(m)
      .filter(k => !hidden.has(k.toLowerCase()) && m[k] !== null)
      .map(k => ({ key: k, value: m[k] ?? null }));
  }

  /**
   * Retourne les prévisions filtrées selon forecastMonths.
   * On prend les N premières entrées du tableau (chaque entrée = 1 mois).
   */
  forecastsOf(obj: ObjectifLivraison): ForecastRow[] {
    const all = obj.resultat?.forecasts ?? [];
    return all.slice(0, this.forecastMonths);
  }

  /**
   * Retourne toutes les prévisions sans filtre (pour le graphique complet si besoin).
   */
  allForecastsOf(obj: ObjectifLivraison): ForecastRow[] {
    return obj.resultat?.forecasts ?? [];
  }

  clustersOf(obj: ObjectifLivraison): ClusterRow[] { return obj.resultat?.clusters ?? []; }

  /** Normalize name to Title Case and map sub-districts to their parent governorate */
  private normalizeName(name: string): string {
    const subDistrictMap: Record<string, string> = {
      'l\'aouina': 'Tunis',
      'laouina': 'Tunis',
      'la aouina': 'Tunis',
      'el aouina': 'Tunis',
      'el menzah': 'Tunis',
      'la marsa': 'Tunis',
      'le bardo': 'Tunis',
      'bardo': 'Tunis',
      'cite el khadra': 'Tunis',
      'cite olympique': 'Tunis',
      'ennasr': 'Ariana',
      'raoued': 'Ariana',
      'ettadhamen': 'Ariana',
      'mnihla': 'Ariana',
      'ezzahra': 'Ben Arous',
      'hammam lif': 'Ben Arous',
      'hammam chott': 'Ben Arous',
      'megrine': 'Ben Arous',
      'fouchana': 'Ben Arous',
    };
    const normalized = name.trim().toLowerCase();
    if (subDistrictMap[normalized]) return subDistrictMap[normalized];
    return normalized.replace(/\b\w/g, c => c.toUpperCase());
  }

  /**
   * Retourne les zones filtrées selon historyMonths.
   * On interprète historyMonths comme un plafond de zones à afficher.
   */
  zonesOf(obj: ObjectifLivraison): ZoneRow[] {
    const raw = obj.resultat?.zones ?? [];
    const map = new Map<string, { totalScore: number; totalLiv: number; nb_livraisons: number }>();

    for (const z of raw) {
      const key = this.normalizeName(z.region);
      const existing = map.get(key);
      const livraisons = z.nb_livraisons ?? 1;
      if (existing) {
        existing.totalScore += z.risk_score * livraisons;
        existing.totalLiv += livraisons;
        existing.nb_livraisons += livraisons;
      } else {
        map.set(key, { totalScore: z.risk_score * livraisons, totalLiv: livraisons, nb_livraisons: livraisons });
      }
    }

    const allZones = Array.from(map.entries())
      .map(([region, v]) => ({
        region,
        risk_score: Math.round(v.totalScore / v.totalLiv),
        nb_livraisons: v.nb_livraisons,
      }))
      .sort((a, b) => b.risk_score - a.risk_score);

    // Appliquer le filtre historyMonths comme nombre max de zones affichées
    return allZones.slice(0, this.historyMonths);
  }

  anomaliesOf(obj: ObjectifLivraison): AnomalieRow[] { return obj.resultat?.anomalies ?? []; }
  regulariteOf(obj: ObjectifLivraison): RegulariteRow[] { return obj.resultat?.regularite_par_mode ?? []; }
  alertesTvaOf(obj: ObjectifLivraison): AlerteTvaRow[] { return obj.resultat?.alertes_tva ?? []; }
  rupturesOf(obj: ObjectifLivraison): RuptureRow[] { return obj.resultat?.ruptures_imminentes ?? []; }
  delaisOf(obj: ObjectifLivraison): DelaiRow[] { return obj.resultat?.delais_par_region ?? []; }
  virementsOf(obj: ObjectifLivraison): VirementRow[] { return obj.resultat?.optimisation_virements ?? []; }

  hasForecasts(obj: ObjectifLivraison): boolean { return this.forecastsOf(obj).length > 0; }
  hasZones(obj: ObjectifLivraison): boolean { return this.zonesOf(obj).length > 0; }
  hasClusters(obj: ObjectifLivraison): boolean { return this.clustersOf(obj).length > 0; }

  hasAnomalies(obj: ObjectifLivraison): boolean { return this.anomaliesOf(obj).length > 0; }
  hasRegularite(obj: ObjectifLivraison): boolean { return this.regulariteOf(obj).length > 0; }
  hasAlerteTva(obj: ObjectifLivraison): boolean { return this.alertesTvaOf(obj).length > 0; }
  hasRuptures(obj: ObjectifLivraison): boolean { return this.rupturesOf(obj).length > 0; }
  hasDelais(obj: ObjectifLivraison): boolean { return this.delaisOf(obj).length > 0; }
  hasVirements(obj: ObjectifLivraison): boolean { return this.virementsOf(obj).length > 0; }

  hasVisualData(obj: ObjectifLivraison): boolean {
    return this.hasForecasts(obj) || this.hasZones(obj) || this.hasClusters(obj);
  }

  isFinancialObjectif(obj: ObjectifLivraison): boolean {
    return this.goalContent(obj.id).categorie === 'financier';
  }

  clusterCaMoyen(c: ClusterRow): number | undefined { return c.ca_moyen; }
  clusterQtyMoyenne(c: ClusterRow): number | undefined { return c.qty_moyenne; }

  clusterTitle(c: ClusterRow, index: number): string {
    const ca = c.ca_moyen ?? 0;
    const qty = c.qty_moyenne ?? 0;
    if (ca > 10000) return 'Gros clients — Commandes volumineuses';
    if (ca > 3000) return 'Clients premium — Achats réguliers à haute valeur';
    if (ca > 500) return 'Clients standard — Volume normal';
    if (ca > 50) return 'Petits acheteurs — Commandes fréquentes à faible montant';
    if (qty > 10) return 'Acheteurs en gros — Fort volume, faible CA unit.';
    const names = [
      'Profil A — Segment dominant',
      'Profil B — Segment secondaire',
      'Profil C — Comportement atypique',
      'Profil D — Cas exceptionnel',
    ];
    return names[index] ?? `Profil ${index + 1}`;
  }

  clusterInsight(c: ClusterRow, index: number): string {
    const ca = c.ca_moyen ?? 0;
    const qty = c.qty_moyenne ?? 0;
    if (ca > 10000) return 'Surveiller en priorité. Ces commandes génèrent le plus de CA — tout retard a un impact financier direct.';
    if (ca > 3000) return 'Fidéliser ces clients. Ils représentent un potentiel élevé — proposer des offres dédiées.';
    if (ca > 500) return 'Maintenir la qualité de service. Ce segment constitue le cœur de l\'activité.';
    if (ca > 50) return 'Automatiser le traitement. Volume important de petites commandes — optimiser la logistique.';
    if (qty > 10) return 'Négocier des conditions de volume avec ces acheteurs réguliers.';
    const insights = [
      'Groupe dominant — surveiller les tendances de ce profil.',
      'Profil secondaire — analyser les différences avec le profil principal.',
      'Comportement atypique — investigation recommandée.',
      'Cas extrêmes — traitement manuel conseillé.',
    ];
    return insights[index] ?? 'Analyser ce segment en détail.';
  }

  clusterPct(c: ClusterRow, obj: ObjectifLivraison): number {
    const total = this.clustersOf(obj).reduce((s, r) => s + r.nb_segments, 0);
    return total > 0 ? Math.round((c.nb_segments / total) * 100) : 0;
  }

  riskColor(score: number): string {
    if (score >= 75) return '#FF9975';
    if (score >= 50) return '#6F7BFF';
    if (score >= 25) return '#378ADD';
    return '#2B3080';
  }

  riskPill(score: number): string {
    if (score >= 75) return 'red-pill';
    if (score >= 50) return 'amber-pill';
    if (score >= 25) return 'blue-pill';
    return 'green-pill';
  }

  ruptureColor(risque: string): string {
    if (risque.startsWith('🔴')) return '#FF9975';
    if (risque.startsWith('🟠')) return '#F6AD55';
    return '#68D391';
  }

  displayTitle(obj: ObjectifLivraison): string { return this.goalContent(obj.id).title; }
  displaySubtitle(obj: ObjectifLivraison): string { return this.goalContent(obj.id).subtitle; }
  displayBusinessValue(obj: ObjectifLivraison): string { return this.goalContent(obj.id).businessValue; }
  displayCategorie(obj: ObjectifLivraison): string {
    return this.goalContent(obj.id).categorie === 'financier' ? 'Financier' : 'Logistique';
  }
  displayCategorieClass(obj: ObjectifLivraison): string {
    return this.goalContent(obj.id).categorie === 'financier' ? 'badge-fin' : 'badge-log';
  }

  forecastValue(row: ForecastRow): number { return Number(row.ca_prevu ?? row.volume_prevu ?? 0); }

  trendVsPrev(rows: ForecastRow[], i: number): string {
    if (i <= 0) return '—';
    const prev = this.forecastValue(rows[i - 1]);
    const curr = this.forecastValue(rows[i]);
    if (!prev) return '—';
    const pct = ((curr - prev) / prev) * 100;
    return `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
  }

  // ── Smart Packaging Recommender — moteur de recommandation ──────────

  packagingFormValid(): boolean {
    const p = this.packagingInput;
    return !!(p.categorie && p.produit.trim() && p.prix !== null && p.prix >= 0
      && p.quantite !== null && p.quantite > 0 && p.lieu);
  }

  predictPackaging(): void {
    if (!this.packagingFormValid()) return;
    this.packagingLoading = true;
    this.packagingResult = null;
    this.packagingError = null;

    // Simulation d'un appel ML (règles métier + scoring)
    setTimeout(() => {
      try {
        this.packagingResult = this.runPackagingEngine(this.packagingInput);
      } catch (e) {
        this.packagingError = 'Erreur lors de la prédiction. Vérifiez les données saisies.';
      }
      this.packagingLoading = false;
      this.cdr.detectChanges();
    }, 900);
  }

  resetPackaging(): void {
    this.packagingInput = { categorie: '', produit: '', prix: null, quantite: null, lieu: '' };
    this.packagingResult = null;
    this.packagingError = null;
  }

  private runPackagingEngine(p: PackagingInput): PackagingResult {
    const prix = p.prix ?? 0;
    const quantite = p.quantite ?? 1;
    const cat = p.categorie.toLowerCase();
    const lieu = p.lieu;

    // Zones à risque humidité : côtes + sud
    const zonesHumides = ['Nabeul', 'Bizerte', 'Sousse', 'Monastir', 'Mahdia', 'Sfax', 'Gabès', 'Médenine', 'Tataouine'];
    const zonesEloignees = ['Kasserine', 'Sidi Bouzid', 'Kébili', 'Tozeur', 'Gafsa', 'Tataouine', 'Médenine'];
    const isHumide = zonesHumides.includes(lieu);
    const isEloigne = zonesEloignees.includes(lieu);

    const reasoning: string[] = [];
    let primary: PackagingType;
    let secondary: PackagingType | undefined;
    let confidence = 75;
    let ecoScore = 50;
    let fragileAlert = false;
    let costEstimate: 'économique' | 'standard' | 'premium' = 'standard';

    // ── Règles de décision ────────────────────────────────────────────

    // 1. Luxe
    if (prix >= 500 || cat.includes('bijoux') || cat.includes('joaillerie')) {
      primary = PACKAGING_TYPES.find(t => t.id === 'luxe')!;
      reasoning.push(`Prix élevé (${prix} TND) → emballage premium recommandé`);
      reasoning.push('Expérience unboxing artisanale pour fidéliser le client');
      confidence = 92; costEstimate = 'premium'; ecoScore = 35;
      if (cat.includes('bijoux')) { fragileAlert = true; secondary = PACKAGING_TYPES.find(t => t.id === 'fragile'); }
    }

    // 2. Fragile
    else if (cat.includes('céramique') || cat.includes('poterie') || cat.includes('verre')
      || cat.includes('électronique')) {
      primary = PACKAGING_TYPES.find(t => t.id === 'fragile')!;
      fragileAlert = true;
      reasoning.push(`Catégorie "${p.categorie}" identifiée comme fragile`);
      reasoning.push('Protection mousse sur mesure + étiquette FRAGILE obligatoire');
      confidence = 95; costEstimate = 'premium'; ecoScore = 30;
      if (isEloigne) { secondary = PACKAGING_TYPES.find(t => t.id === 'renforce'); reasoning.push(`Zone éloignée (${lieu}) → renforcement recommandé`); }
    }

    // 3. Anti-humidité
    else if (cat.includes('alimenta') || cat.includes('épicerie') || cat.includes('huile')
      || cat.includes('naturel') || isHumide) {
      primary = PACKAGING_TYPES.find(t => t.id === 'anti_humidite')!;
      reasoning.push(cat.includes('alimenta') || cat.includes('huile')
        ? `Produit alimentaire/naturel → protection anti-humidité indispensable`
        : `Gouvernorat côtier (${lieu}) → risque humidité élevé`);
      reasoning.push('Matériaux recyclés : score environnemental optimisé');
      confidence = 88; costEstimate = 'standard'; ecoScore = 82;
    }

    // 4. Renforcé
    else if (quantite > 20 || isEloigne || cat.includes('maroquinerie')) {
      primary = PACKAGING_TYPES.find(t => t.id === 'renforce')!;
      if (quantite > 20) reasoning.push(`Quantité importante (${quantite} unités) → cerclage recommandé`);
      if (isEloigne) reasoning.push(`Zone éloignée (${lieu}) → emballage résistant aux manipulations multiples`);
      confidence = 85; costEstimate = 'standard'; ecoScore = 45;
    }

    // 5. Standard (défaut)
    else {
      primary = PACKAGING_TYPES.find(t => t.id === 'standard')!;
      reasoning.push(`Produit standard (${prix} TND, ${quantite} unité(s))`);
      reasoning.push('Zone urbaine accessible — carton standard suffisant');
      confidence = 80; costEstimate = 'économique'; ecoScore = 60;
    }

    // Ajustements croisés
    if (cat.includes('cosméti') || cat.includes('bougie') || cat.includes('parfum')) {
      if (primary.id !== 'luxe') {
        secondary = PACKAGING_TYPES.find(t => t.id === 'luxe');
        reasoning.push('Produit cosmétique/parfum → option luxe envisageable pour différenciation');
      }
      ecoScore = Math.min(ecoScore + 10, 100);
    }

    if (quantite >= 10 && primary.id === 'standard') {
      confidence -= 5;
      reasoning.push(`Lot de ${quantite} unités — prévoir calage supplémentaire`);
    }

    return { primary, secondary, confidence, reasoning, costEstimate, ecoScore, fragileAlert };
  }

  packagingConfidenceClass(conf: number): string {
    if (conf >= 90) return 'conf-high';
    if (conf >= 75) return 'conf-med';
    return 'conf-low';
  }

  packagingCostIcon(cost: 'économique' | 'standard' | 'premium'): string {
    return { économique: '💚', standard: '🔵', premium: '🟠' }[cost];
  }

  // ─────────────────────────────────────────────────────────────────────
  formatMetricLabel(key: string): string {
    const labels: Record<string, string> = {
      livraisons_analysees: 'Livraisons analysées', transactions_analysees: 'Transactions analysées',
      anomalies_detectees: 'Anomalies détectées', transactions_normales: 'Transactions normales',
      taux_anomalie_pct: 'Taux anomalie (%)', score_moyen_anomalie: 'Score moyen anomalie',
      modes_paiement_analyses: 'Modes de paiement', r2_prevision_flux: 'R² prévision flux',
      alertes_tva_suspectes: 'Alertes TVA suspectes', categories_analysees: 'Catégories analysées',
      categories_critique: 'Catégories critiques', categories_elevees: 'Catégories élevées',
      total_virements_analyse: 'Virements analysés', combinaisons_region_methode: 'Combinaisons région × méthode',
      score_moyen: 'Score moyen', score_max: 'Score max',
      critique: 'Critique', eleve: 'Élevé', moyen: 'Moyen', faible: 'Faible',
    };
    return labels[key] ?? key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }

  formatCell(v: string | number | null | undefined): string {
    if (v === null || v === undefined || v === '') return '—';
    if (typeof v === 'number') return this.formatNumber(v);
    return `${v}`;
  }

  // ── Chart rendering ───────────────────────────────────────────────────

  private scheduleChart(): void {
    if (this.chartLoadPending) return;
    this.chartLoadPending = true;
    setTimeout(() => {
      this.chartLoadPending = false;
      const canvas = document.getElementById('mlv-chart-canvas');
      if (!canvas) {
        setTimeout(() => this.renderChart(), 150);
      } else {
        this.renderChart();
      }
    }, 200);
  }

  private destroyChart(): void {
    if (this.chart) { this.chart.destroy(); this.chart = null; }
  }

  private renderChart(): void {
    const objectif = this.currentObjectif();
    if (!objectif || !this.hasVisualData(objectif)) { this.destroyChart(); return; }

    const canvas = document.getElementById('mlv-chart-canvas') as HTMLCanvasElement | null;
    if (!canvas) {
      setTimeout(() => {
        const retryCanvas = document.getElementById('mlv-chart-canvas') as HTMLCanvasElement | null;
        if (retryCanvas) this.buildChart(retryCanvas, objectif);
      }, 200);
      return;
    }
    this.buildChart(canvas, objectif);
  }

  private buildChart(canvas: HTMLCanvasElement, objectif: ObjectifLivraison): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    this.destroyChart();

    const build = () => {
      const ChartJS = (window as any).Chart;
      if (!ChartJS) return;
      this.ngZone.runOutsideAngular(() => {
        this.chart = new ChartJS(ctx, this.chartConfigFor(objectif));
      });
    };

    if (!(window as any).Chart) {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js';
      s.onload = () => build();
      document.head.appendChild(s);
    } else {
      build();
    }
  }

  private chartConfigFor(obj: ObjectifLivraison): any {
    // Pour le graphique on utilise les données filtrées par forecastMonths
    const forecasts = this.forecastsOf(obj);
    const zones = this.zonesOf(obj);
    const clusters = this.clustersOf(obj);

    if (forecasts.length) {
      return {
        type: 'line',
        data: {
          labels: forecasts.map(f => f.periode),
          datasets: [{
            label: `Projection (${this.forecastMonths} mois)`,
            data: forecasts.map(f => f.ca_prevu ?? f.volume_prevu ?? 0),
            borderColor: '#2B3080', backgroundColor: 'rgba(43,48,128,0.12)',
            borderWidth: 2.5, tension: 0.38, pointRadius: 4,
            pointBackgroundColor: '#FF9975', fill: true,
          }]
        },
        options: this.baseChartOptions(`Prévisions — ${this.forecastMonths} prochains mois`),
      };
    }

    if (zones.length) {
      return {
        type: 'bar',
        data: {
          labels: zones.slice(0, 8).map(z => z.region),
          datasets: [{
            label: 'Score de risque',
            data: zones.slice(0, 8).map(z => z.risk_score),
            backgroundColor: zones.slice(0, 8).map(z => this.riskColor(z.risk_score) + 'AA'),
            borderColor: zones.slice(0, 8).map(z => this.riskColor(z.risk_score)),
            borderWidth: 1.5, borderRadius: 8,
          }]
        },
        options: this.baseChartOptions(`${this.displayTitle(obj)} — ${this.historyMonths} derniers mois`),
      };
    }

    const opts = this.baseChartOptions('Poids des segments');
    delete opts.scales;

    return {
      type: 'doughnut',
      data: {
        labels: clusters.map(c => `Segment ${c.cluster}`),
        datasets: [{
          data: clusters.map(c => c.nb_segments),
          backgroundColor: this.clusterColors, borderWidth: 1,
        }]
      },
      options: opts,
    };
  }

  private baseChartOptions(title: string): any {
    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: true, position: 'bottom', labels: { font: { family: 'Nunito' } } },
        tooltip: { mode: 'index', intersect: false },
        title: { display: true, text: title, color: '#2B3080', font: { size: 12, weight: '700', family: 'Nunito' } },
      },
      scales: {
        x: { grid: { color: 'rgba(43,48,128,0.04)' }, ticks: { color: '#8892B0', font: { family: 'Nunito' } } },
        y: { grid: { color: 'rgba(43,48,128,0.04)' }, ticks: { color: '#8892B0', font: { family: 'Nunito' } } },
      },
    };
  }

  private goalContent(id: string): GoalPresentation {
    const map: Record<string, GoalPresentation> = {
      clustering_segments: {
        title: 'Segmentation des commandes anormales',
        subtitle: 'Repère automatiquement les groupes de commandes avec comportements similaires.',
        businessValue: 'Cibler rapidement les actions correctives sur les segments les plus sensibles.',
        categorie: 'logistique',
      },
      serie_temporelle: {
        title: 'Prévision des commandes',
        subtitle: 'Anticipe les volumes et les pics de commandes sur les prochaines périodes.',
        businessValue: 'Réduire les retards, éviter les ruptures de stock et mieux planifier.',
        categorie: 'logistique',
      },
      regression_total: {
        title: 'Prédiction du montant de commande',
        subtitle: 'Estime le montant total d\'une commande avant finalisation.',
        businessValue: 'Facilite la gestion des flux financiers et l\'anticipation des virements.',
        categorie: 'logistique',
      },
      classification_risque: {
        title: 'Pilotage et cartographie des risques',
        subtitle: 'Détecte et visualise les livraisons sensibles par gouvernorat.',
        businessValue: 'Réduire les incidents et cibler les contrôles terrain.',
        categorie: 'logistique',
      },
      anomalies_financieres: {
        title: 'Détection des anomalies financières',
        subtitle: 'Isolation Forest sur montants, TVA et quantités pour repérer les transactions suspectes.',
        businessValue: 'Réduire les fraudes, erreurs de facturation et virements anormaux avant validation.',
        categorie: 'financier',
      },
      flux_financiers: {
        title: 'Optimisation des flux financiers',
        subtitle: 'Prévision du CA par mode de paiement + score de régularité des virements.',
        businessValue: 'Planifier les encaissements, réduire les délais et alerter sur les anomalies TVA.',
        categorie: 'financier',
      },
      gestion_logistique_financiere: {
        title: 'Gestion logistique & financière',
        subtitle: 'Ruptures imminentes, délais par région, virements fournisseurs.',
        businessValue: 'Anticiper les ruptures, optimiser les délais et consolider les paiements.',
        categorie: 'financier',
      },
      packaging_recommender: {
        title: 'Smart Packaging Recommender',
        subtitle: 'Prédit le type d\'emballage optimal selon la catégorie, le prix, la quantité et la destination.',
        businessValue: 'Réduire les colis endommagés, optimiser les coûts et améliorer l\'expérience client artisanale.',
        categorie: 'logistique',
      },
    };
    return map[id] ?? {
      title: 'Objectif business',
      subtitle: 'Suivi intelligent des performances livraison.',
      businessValue: 'Améliore les décisions opérationnelles.',
      categorie: 'logistique',
    };
  }

  private formatNumber(v: number): string {
    if (!Number.isFinite(v)) return '—';
    if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
    if (Math.abs(v) >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
    return `${Math.round(v * 100) / 100}`;
  }

  // ── Interactive Map Methods ──────────────────────────────────────────
  scheduleMapInit(): void {
    // Initialize map when container is ready
    // Use multiple attempts to ensure DOM is ready
    let attempts = 0;
    const maxAttempts = 10;

    const tryInit = () => {
      attempts++;
      console.log(`🗺️ scheduleMapInit attempt ${attempts}/${maxAttempts}`);

      if (!this.mapContainer?.nativeElement) {
        console.warn(`❌ Map container not found (attempt ${attempts})`);
        if (attempts < maxAttempts) {
          setTimeout(tryInit, 200);
        }
        return;
      }

      const containerEl = this.mapContainer.nativeElement;
      const isVisible = containerEl.offsetParent !== null;
      const hasHeight = containerEl.offsetHeight > 0;
      const hasWidth = containerEl.offsetWidth > 0;

      console.log(`📏 Container state: visible=${isVisible}, height=${containerEl.offsetHeight}px, width=${containerEl.offsetWidth}px`);

      if (!isVisible || !hasHeight || !hasWidth) {
        console.log(`⏱️ Container not ready, retrying (attempt ${attempts}/${maxAttempts})...`);
        if (attempts < maxAttempts) {
          setTimeout(tryInit, 200);
        }
        return;
      }

      const currentObj = this.currentObjectif();
      console.log('📋 Current objectif:', currentObj?.id, currentObj?.titre);

      const hasZones = currentObj ? (this.zonesOf(currentObj)?.length ?? 0) > 0 : false;
      console.log('📍 Has zones:', hasZones, 'Zone count:', currentObj ? (this.zonesOf(currentObj)?.length ?? 0) : 0);

      if (!hasZones) {
        console.warn('⚠️ No zones found for current objectif');
        return;
      }

      if (!this.map) {
        console.log('✅ Initializing map now');
        this.initRiskMap();
      } else {
        console.log('🔄 Updating map markers');
        this.updateRiskMapMarkers();
      }
    };

    // Start trying immediately with increased delay for first attempt
    setTimeout(tryInit, 200);
  }

  destroyMap(): void {
    if (this.map) {
      this.map.remove();
      this.map = null as any;
      this.mapMarkers = [];
    }
  }

  initRiskMap(): void {
    if (!this.mapContainer?.nativeElement) {
      console.warn('❌ initRiskMap: container element is null/undefined');
      return;
    }

    if (this.map) {
      console.log('⚠️ initRiskMap: map already exists, destroying first');
      this.destroyMap();
    }

    try {
      console.log('🗺️ Creating Leaflet map...');
      const container = this.mapContainer.nativeElement;
      console.log('📏 Container dimensions:', { width: container.offsetWidth, height: container.offsetHeight });

      // Ensure container has dimensions
      if (container.offsetWidth === 0 || container.offsetHeight === 0) {
        console.error('❌ Container has zero dimensions!');
        setTimeout(() => this.initRiskMap(), 500);
        return;
      }

      // Initialize Leaflet map centered on Tunisia
      this.map = L.map(container, {
        center: [35.7, 9.5],
        zoom: 7,
        zoomControl: true,
        scrollWheelZoom: true,
      });

      // Force a resize to ensure the map renders properly
      setTimeout(() => {
        if (this.map) {
          console.log('🔄 Triggering map invalidateSize');
          this.map.invalidateSize();
        }
      }, 100);

      console.log('✅ Map created successfully');

      // Add OpenStreetMap tiles
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 10,
        minZoom: 6,
      }).addTo(this.map);
      console.log('✅ Tiles added');

      // Render zone markers
      this.updateRiskMapMarkers();
    } catch (error) {
      console.error('❌ Error initializing map:', error);
      this.map = null as any;
    }
  }

  updateRiskMapMarkers(): void {
    if (!this.map) {
      console.warn('❌ updateRiskMapMarkers: map not initialized');
      return;
    }

    const currentObj = this.currentObjectif();
    if (!currentObj) {
      console.warn('❌ updateRiskMapMarkers: no current objectif');
      return;
    }

    const zones = this.zonesOf(currentObj);
    console.log('📍 Adding markers for zones:', zones.length);

    // Clear existing markers
    this.mapMarkers.forEach(marker => this.map.removeLayer(marker));
    this.mapMarkers = [];

    // Create a map of zone names to risk scores for quick lookup
    const zoneRiskMap = new Map(zones.map(z => [z.region.toLowerCase(), z.risk_score]));

    // Add markers for each zone
    this.tunisieZones.forEach(zone => {
      const riskScore = zoneRiskMap.get(zone.name.toLowerCase()) ?? 0;
      const color = this.getRiskColor(riskScore);
      const radius = 20 + (riskScore / 100) * 15; // Size varies with risk

      const marker = L.circleMarker([zone.lat, zone.lng], {
        radius: radius,
        fillColor: color,
        color: color,
        weight: 2,
        opacity: 0.8,
        fillOpacity: 0.7,
      }).addTo(this.map);

      // Add popup with zone information
      marker.bindPopup(`
        <div style="font-weight: 700; color: #2B3080; margin-bottom: 6px;">${zone.name}</div>
        <div style="font-size: 11px; color: #647091;">
          <strong>Risque:</strong> ${riskScore}/100<br>
          <strong>Statut:</strong> ${riskScore < 33 ? '✅ Faible' : riskScore < 66 ? '⚠️ Moyen' : '🔴 Élevé'}
        </div>
      `);

      this.mapMarkers.push(marker);
    });

    // Fit map to markers
    if (this.mapMarkers.length > 0) {
      const bounds = L.latLngBounds(this.mapMarkers.map(m => m.getLatLng()));
      this.map.fitBounds(bounds, { padding: [50, 50] });
    }
  }

  getRiskColor(riskScore: number): string {
    if (riskScore < 33) return '#2a9d5c';    // Green - Low risk
    if (riskScore < 66) return '#378ADD';    // Blue - Medium risk
    return '#FF9975';                        // Orange - High risk
  }
}