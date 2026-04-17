import { Component, OnDestroy, OnInit, ChangeDetectorRef, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ApiService } from '../../services/api.service';
import { ThemeService } from '../../services/theme.service';

type MetricsMap = Record<string, string | number | null>;

interface ForecastRow      { periode: string; ca_prevu?: number; volume_prevu?: number; }
interface ClusterRow       { cluster: number; nb_segments: number; ca_moyen?: number; qty_moyenne?: number; livraisons_moy?: number; }
interface ZoneRow          { region: string; risk_score: number; nb_livraisons?: number; }

interface MetricEntry      { key: string; value: string | number | null; }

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

@Component({
  selector: 'app-ml-livraison',
  standalone: true,
  imports: [CommonModule],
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

  clusterColors = ['#2B3080', '#6F7BFF', '#378ADD', '#FF9975', '#9AA3FF', '#8BC0F2'];

  constructor(
    public api: ApiService,
    public theme: ThemeService,
    private cdr: ChangeDetectorRef,
    private ngZone: NgZone
  ) {}

  ngOnInit(): void { this.load(); }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.destroyChart();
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
        },
        error: (e) => {
          this.error = e?.error?.error || 'Erreur lors du chargement des objectifs livraison';
          this.loading = false;
        }
      });
  }

  objectifs(): ObjectifLivraison[] { 
    const excluded = new Set([
      'packaging_innovant',
      'geo_risque',
      'clustering_segments',
      'serie_temporelle',
      'regression_total',
    ]);
    return (this.data?.objectifs ?? []).filter(o => !excluded.has(o.id)); 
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
    this.cdr.detectChanges();
    // Let Angular fully render the new panel before scheduling the chart
    setTimeout(() => this.scheduleChart(), 0);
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

  forecastsOf(obj: ObjectifLivraison): ForecastRow[]           { return obj.resultat?.forecasts ?? []; }
  clustersOf(obj: ObjectifLivraison): ClusterRow[]             { return obj.resultat?.clusters ?? []; }

  /** Normalize name to Title Case and map sub-districts to their parent governorate */
  private normalizeName(name: string): string {
    // Map known sub-districts/neighborhoods to their parent governorate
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
    // Title Case
    return normalized.replace(/\b\w/g, c => c.toUpperCase());
  }

  /** Deduplicate zones by normalized city name, merging risk scores by weighted average */
  zonesOf(obj: ObjectifLivraison): ZoneRow[] {
    const raw = obj.resultat?.zones ?? [];
    const map = new Map<string, { totalScore: number; totalLiv: number; nb_livraisons: number }>();

    for (const z of raw) {
      const key = this.normalizeName(z.region);
      const existing = map.get(key);
      const livraisons = z.nb_livraisons ?? 1;
      if (existing) {
        existing.totalScore += z.risk_score * livraisons;
        existing.totalLiv   += livraisons;
        existing.nb_livraisons += livraisons;
      } else {
        map.set(key, { totalScore: z.risk_score * livraisons, totalLiv: livraisons, nb_livraisons: livraisons });
      }
    }

    return Array.from(map.entries())
      .map(([region, v]) => ({
        region,
        risk_score: Math.round(v.totalScore / v.totalLiv),
        nb_livraisons: v.nb_livraisons,
      }))
      .sort((a, b) => b.risk_score - a.risk_score); // highest risk first
  }


  anomaliesOf(obj: ObjectifLivraison): AnomalieRow[]     { return obj.resultat?.anomalies ?? []; }
  regulariteOf(obj: ObjectifLivraison): RegulariteRow[]  { return obj.resultat?.regularite_par_mode ?? []; }
  alertesTvaOf(obj: ObjectifLivraison): AlerteTvaRow[]   { return obj.resultat?.alertes_tva ?? []; }
  rupturesOf(obj: ObjectifLivraison): RuptureRow[]       { return obj.resultat?.ruptures_imminentes ?? []; }
  delaisOf(obj: ObjectifLivraison): DelaiRow[]           { return obj.resultat?.delais_par_region ?? []; }
  virementsOf(obj: ObjectifLivraison): VirementRow[]     { return obj.resultat?.optimisation_virements ?? []; }

  hasForecasts(obj: ObjectifLivraison): boolean  { return this.forecastsOf(obj).length > 0; }
  hasZones(obj: ObjectifLivraison): boolean      { return this.zonesOf(obj).length > 0; }
  hasClusters(obj: ObjectifLivraison): boolean   { return this.clustersOf(obj).length > 0; }

  hasAnomalies(obj: ObjectifLivraison): boolean  { return this.anomaliesOf(obj).length > 0; }
  hasRegularite(obj: ObjectifLivraison): boolean { return this.regulariteOf(obj).length > 0; }
  hasAlerteTva(obj: ObjectifLivraison): boolean  { return this.alertesTvaOf(obj).length > 0; }
  hasRuptures(obj: ObjectifLivraison): boolean   { return this.rupturesOf(obj).length > 0; }
  hasDelais(obj: ObjectifLivraison): boolean     { return this.delaisOf(obj).length > 0; }
  hasVirements(obj: ObjectifLivraison): boolean  { return this.virementsOf(obj).length > 0; }

  hasVisualData(obj: ObjectifLivraison): boolean {
    return this.hasForecasts(obj) || this.hasZones(obj) || this.hasClusters(obj);
  }

  isFinancialObjectif(obj: ObjectifLivraison): boolean {
    return this.goalContent(obj.id).categorie === 'financier';
  }

  clusterCaMoyen(c: ClusterRow): number | undefined   { return c.ca_moyen; }
  clusterQtyMoyenne(c: ClusterRow): number | undefined { return c.qty_moyenne; }

  clusterTitle(c: ClusterRow, index: number): string {
    const ca = c.ca_moyen ?? 0;
    const qty = c.qty_moyenne ?? 0;
    // Naming based on CA + quantity thresholds
    if (ca > 10000) return 'Gros clients — Commandes volumineuses';
    if (ca > 3000)  return 'Clients premium — Achats réguliers à haute valeur';
    if (ca > 500)   return 'Clients standard — Volume normal';
    if (ca > 50)    return 'Petits acheteurs — Commandes fréquentes à faible montant';
    if (qty > 10)   return 'Acheteurs en gros — Fort volume, faible CA unit.';
    // Fallback neutral names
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
    if (ca > 3000)  return 'Fidéliser ces clients. Ils représentent un potentiel élevé — proposer des offres dédiées.';
    if (ca > 500)   return 'Maintenir la qualité de service. Ce segment constitue le cœur de l\'activité.';
    if (ca > 50)    return 'Automatiser le traitement. Volume important de petites commandes — optimiser la logistique.';
    if (qty > 10)   return 'Négocier des conditions de volume avec ces acheteurs réguliers.';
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

  displayTitle(obj: ObjectifLivraison): string         { return this.goalContent(obj.id).title; }
  displaySubtitle(obj: ObjectifLivraison): string      { return this.goalContent(obj.id).subtitle; }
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

  // ── Chart rendering via document.getElementById (no ViewChild issues) ──────

  private scheduleChart(): void {
    if (this.chartLoadPending) return;
    this.chartLoadPending = true;
    setTimeout(() => {
      this.chartLoadPending = false;
      const canvas = document.getElementById('mlv-chart-canvas');
      if (!canvas) {
        // Canvas not yet in DOM, retry once after Angular finishes rendering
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
      // DOM not ready yet — retry once more after a short delay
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
    const forecasts = this.forecastsOf(obj);
    const zones     = this.zonesOf(obj);
    const clusters  = this.clustersOf(obj);

    if (forecasts.length) {
      return {
        type: 'line',
        data: {
          labels: forecasts.map(f => f.periode),
          datasets: [{
            label: 'Projection',
            data: forecasts.map(f => f.ca_prevu ?? f.volume_prevu ?? 0),
            borderColor: '#2B3080', backgroundColor: 'rgba(43,48,128,0.12)',
            borderWidth: 2.5, tension: 0.38, pointRadius: 4,
            pointBackgroundColor: '#FF9975', fill: true,
          }]
        },
        options: this.baseChartOptions('Prévisions par période'),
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
        options: this.baseChartOptions(this.displayTitle(obj)),
      };
    }

    const opts = this.baseChartOptions('Poids des segments');
    delete opts.scales; // Remove scales to prevent Chart.js v4 crash on doughnut charts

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
    if (Math.abs(v) >= 1_000)     return `${(v / 1_000).toFixed(1)}K`;
    return `${Math.round(v * 100) / 100}`;
  }
}
