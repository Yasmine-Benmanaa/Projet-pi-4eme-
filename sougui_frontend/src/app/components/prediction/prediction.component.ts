import { Component, OnInit, OnDestroy, ElementRef, ViewChild, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ApiService } from '../../services/api.service';
import { ThemeService } from '../../services/theme.service';

@Component({
  selector: 'app-prediction',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './prediction.component.html',
  styleUrl: './prediction.component.css'
})
export class PredictionComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('chartCanvas')       chartCanvas!: ElementRef<HTMLCanvasElement>;
  @ViewChild('demandChartCanvas') demandChartCanvas!: ElementRef<HTMLCanvasElement>;

  // ── Onglets ───────────────────────────────────────────────────────────────
  activeTab: string = 'ca';

  // ── Prédiction CA ─────────────────────────────────────────────────────────
  data: any = null;
  topProducts: any[] = [];
  loading = false;
  error: string | null = null;
  method = 'arima';
  periods = 6;
  monthsBack = 12;

  // ── Prédiction Demande ────────────────────────────────────────────────────
  demandProducts: any[] = [];
  demandCategories: string[] = [];
  selectedCategory: string = '';
  selectedProduct: any = null;
  demandData: any = null;
  demandLoading = false;
  demandError: string | null = null;
  demandPeriods = 6;

  private chart: any = null;
  private demandChart: any = null;
  private destroy$ = new Subject<void>();

  constructor(
    private api: ApiService,
    private route: ActivatedRoute,
    private router: Router,
    public theme: ThemeService
  ) {}

  ngOnInit() {
    this.route.queryParamMap
      .pipe(takeUntil(this.destroy$))
      .subscribe((params) => {
        const tab = params.get('tab');
        if (tab === 'ca' || tab === 'demand') {
          this.setTab(tab, false);
        }
      });

    this.loadPrediction();
    this.loadDemandProducts();
  }

  ngAfterViewInit() {}

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
    if (this.chart)       { this.chart.destroy();       this.chart = null; }
    if (this.demandChart) { this.demandChart.destroy();  this.demandChart = null; }
  }

  // ── Computed ──────────────────────────────────────────────────────────────

  get avgActual(): number {
    if (!this.data?.data) return 0;
    const actuals = this.data.data.filter((d: any) => d.actual !== null).map((d: any) => d.actual);
    return actuals.length ? actuals.reduce((a: number, b: number) => a + b, 0) / actuals.length : 0;
  }

  get avgForecast(): number {
    if (!this.data?.data) return 0;
    const forecasts = this.data.data.filter((d: any) => d.is_forecast).map((d: any) => d.predicted);
    return forecasts.length ? forecasts.reduce((a: number, b: number) => a + b, 0) / forecasts.length : 0;
  }

  get trend(): number {
    if (!this.avgActual || !this.avgForecast) return 0;
    return Math.round(((this.avgForecast - this.avgActual) / this.avgActual) * 100);
  }

  get forecastCount(): number {
    return this.data?.data?.filter((d: any) => d.is_forecast).length || 0;
  }

  get filteredDemandProducts(): any[] {
    const category = this.selectedCategory?.trim();
    return this.demandProducts.filter((p: any) => !category || p.categorie === category);
  }

  // ── Tab management ────────────────────────────────────────────────────────

  setTab(tab: string, updateUrl = true) {
    if (tab !== 'ca' && tab !== 'demand') return;
    this.activeTab = tab;
    if (tab === 'demand' && !this.demandProducts.length) {
      this.loadDemandProducts();
    }
    if (updateUrl) {
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { tab },
        queryParamsHandling: 'merge'
      });
    }
  }

  isDemandTab(): boolean { return this.activeTab === 'demand'; }
  isCaTab():     boolean { return this.activeTab === 'ca'; }

  // ── Prédiction CA ─────────────────────────────────────────────────────────

  loadPrediction() {
    this.loading = true;
    this.error = null;
    this.data = null;

    this.api.getPrediction(this.periods, this.method, this.monthsBack)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.data = res;
          this.loading = false;
          setTimeout(() => this.renderChart(), 100);
          this.loadTopProducts();
        },
        error: (e) => {
          this.error = e?.error?.error || 'Erreur de connexion au backend Flask';
          this.loading = false;
        }
      });
  }

  loadTopProducts() {
    this.api.getTopProductsPrediction()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => this.topProducts = res,
        error: () => this.topProducts = []
      });
  }

  renderChart() {
    if (!this.chartCanvas || !this.data?.data) return;
    const canvas = this.chartCanvas.nativeElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (this.chart) { this.chart.destroy(); this.chart = null; }

    const rows    = this.data.data;
    const labels  = rows.map((r: any) => r.label);
    const actuals = rows.map((r: any) => r.actual);
    const preds   = rows.map((r: any) => r.is_forecast ? r.predicted : null);
    const uppers  = rows.map((r: any) => r.upper);
    const lowers  = rows.map((r: any) => r.lower);

    const buildChart = () => {
      const ChartJS = (window as any).Chart;
      this.chart = new ChartJS(ctx, {
        type: 'line',
        data: {
          labels,
          datasets: [
            {
              label: 'CA Réel (TND)', data: actuals,
              borderColor: '#1E2A78', backgroundColor: 'rgba(30,42,120,0.08)',
              borderWidth: 2.5, pointBackgroundColor: '#1E2A78',
              pointRadius: 4, tension: 0.4, fill: false
            },
            {
              label: 'CA Prévu (TND)', data: preds,
              borderColor: '#FF9975', backgroundColor: 'rgba(255,153,117,0.1)',
              borderWidth: 2.5, borderDash: [6, 3],
              pointBackgroundColor: '#FF9975', pointRadius: 5,
              tension: 0.4, fill: false
            },
            {
              label: 'Borne haute', data: uppers,
              borderColor: 'transparent', backgroundColor: 'rgba(255,153,117,0.12)',
              borderWidth: 0, pointRadius: 0, tension: 0.4, fill: '+1'
            },
            {
              label: 'Borne basse', data: lowers,
              borderColor: 'transparent', backgroundColor: 'rgba(255,153,117,0.12)',
              borderWidth: 0, pointRadius: 0, tension: 0.4, fill: false
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: true,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx: any) => {
                  if (ctx.raw === null) return null;
                  return `${ctx.dataset.label}: ${this.formatVal(ctx.raw)} TND`;
                }
              }
            }
          },
          scales: {
            x: { grid: { color: 'rgba(0,0,0,0.04)' }, ticks: { font: { size: 11 }, color: '#8892B0' } },
            y: {
              grid: { color: 'rgba(0,0,0,0.04)' },
              ticks: { font: { size: 11 }, color: '#8892B0', callback: (v: number) => this.formatVal(v) }
            }
          }
        }
      });
    };

    if (!(window as any).Chart) {
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js';
      script.onload = buildChart;
      document.head.appendChild(script);
    } else {
      buildChart();
    }
  }

  // ── Prédiction Demande ────────────────────────────────────────────────────

  loadDemandProducts() {
    this.api.getDemandProducts()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.demandProducts = res;
          this.demandCategories = Array.from(
            new Set(
              (res || [])
                .map((p: any) => p.categorie)
                .filter((cat: any) => !!cat)
            )
          ).sort((a, b) => a.localeCompare(b));
        },
        error: ()    => {
          this.demandProducts = [];
          this.demandCategories = [];
        }
      });
  }

  onCategoryChange() {
    this.selectedProduct = null;
    this.demandData = null;
    this.demandError = null;
    if (this.demandChart) { this.demandChart.destroy(); this.demandChart = null; }
  }

  loadDemandPrediction() {
    if (!this.selectedProduct) return;
    this.demandLoading = true;
    this.demandError = null;
    this.demandData = null;
    if (this.demandChart) { this.demandChart.destroy(); this.demandChart = null; }

    this.api.predictDemand(this.selectedProduct.id_produit, this.demandPeriods)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.demandData = res;
          this.demandLoading = false;
          setTimeout(() => this.renderDemandChart(), 150);
        },
        error: (e) => {
          this.demandError = e?.error?.error || 'Erreur de prédiction demande';
          this.demandLoading = false;
        }
      });
  }

  renderDemandChart() {
    if (!this.demandChartCanvas || !this.demandData) return;
    const canvas = this.demandChartCanvas.nativeElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (this.demandChart) { this.demandChart.destroy(); this.demandChart = null; }

    const hist     = this.demandData.historique || [];
    const forecast = this.demandData.forecasts  || [];

    // Merge : historique + séparateur + prévisions
    const histLabels  = hist.map((h: any) => h.label);
    const foreLabels  = forecast.map((f: any) => f.label);
    const allLabels   = [...histLabels, ...foreLabels];

    const histData  = hist.map((h: any) => h.qty);
    // Pour le graphique : null pour les périodes de prévision sur la série historique
    const histFull  = [...histData, ...Array(forecast.length).fill(null)];
    // Série prévision : null pour l'historique + dernier point hist pour jonction visuelle + prévisions
    const lastHistQty = histData.length > 0 ? histData[histData.length - 1] : null;
    const foreFull  = [
      ...Array(hist.length - 1).fill(null),
      lastHistQty,
      ...forecast.map((f: any) => f.qty_pred)
    ];

    const buildDemandChart = () => {
      const ChartJS = (window as any).Chart;
      this.demandChart = new ChartJS(ctx, {
        type: 'line',
        data: {
          labels: allLabels,
          datasets: [
            {
              label: 'Quantité réelle',
              data: histFull,
              borderColor: '#1E2A78',
              backgroundColor: 'rgba(30,42,120,0.07)',
              borderWidth: 2.5,
              pointBackgroundColor: '#1E2A78',
              pointRadius: 4,
              tension: 0.35,
              fill: false
            },
            {
              label: `Prévision (${this.demandData.modele_utilise})`,
              data: foreFull,
              borderColor: '#FF9975',
              backgroundColor: 'rgba(255,153,117,0.10)',
              borderWidth: 2.5,
              borderDash: [6, 3],
              pointBackgroundColor: '#FF9975',
              pointRadius: 5,
              tension: 0.35,
              fill: false
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: true,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { display: false },
            annotation: {},
            tooltip: {
              callbacks: {
                label: (ctx: any) => {
                  if (ctx.raw === null) return null;
                  return `${ctx.dataset.label}: ${Math.round(ctx.raw)} unités`;
                }
              }
            }
          },
          scales: {
            x: {
              grid: { color: 'rgba(0,0,0,0.04)' },
              ticks: { font: { size: 10 }, color: '#8892B0', maxRotation: 45 }
            },
            y: {
              grid: { color: 'rgba(0,0,0,0.04)' },
              ticks: {
                font: { size: 11 }, color: '#8892B0',
                callback: (v: number) => v >= 1000 ? (v / 1000).toFixed(1) + 'K' : Math.round(v).toString()
              }
            }
          }
        }
      });
    };

    if (!(window as any).Chart) {
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js';
      script.onload = buildDemandChart;
      document.head.appendChild(script);
    } else {
      buildDemandChart();
    }
  }

  // ── Utils ─────────────────────────────────────────────────────────────────

  formatVal(val: number): string {
    if (val === null || val === undefined) return '—';
    if (val >= 1_000_000) return (val / 1_000_000).toFixed(2) + 'M';
    if (val >= 1_000)     return (val / 1_000).toFixed(1) + 'K';
    return Math.round(val).toString();
  }

  compareProduct(a: any, b: any): boolean {
    return a && b && a.id_produit === b.id_produit;
  }
}
