import { Component, OnInit, ElementRef, ViewChild, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';

@Component({
  selector: 'app-prediction',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="prediction-page">

      <!-- Header -->
      <div class="page-header">
        <div class="header-left">
          <div class="header-icon">📈</div>
          <div>
            <h1>Prédiction des Ventes</h1>
            <p>Modèle ARIMA · Forecast mensuel · Sougui.TN</p>
          </div>
        </div>
        <div class="header-controls">
          <div class="control-group">
            <label>Méthode</label>
            <select [(ngModel)]="method" (change)="loadPrediction()">
              <option value="arima">ARIMA</option>
              <option value="prophet">Prophet</option>
            </select>
          </div>
          <div class="control-group">
            <label>Mois à prévoir</label>
            <select [(ngModel)]="periods" (change)="loadPrediction()">
              <option [value]="3">3 mois</option>
              <option [value]="6">6 mois</option>
              <option [value]="12">12 mois</option>
            </select>
          </div>
          <div class="control-group">
            <label>Historique</label>
            <select [(ngModel)]="monthsBack" (change)="loadPrediction()">
              <option [value]="6">6 mois</option>
              <option [value]="12">12 mois</option>
              <option [value]="24">24 mois</option>
            </select>
          </div>
          <button class="btn-refresh" (click)="loadPrediction()" [disabled]="loading">
            <span *ngIf="!loading">↻ Actualiser</span>
            <span *ngIf="loading">Calcul...</span>
          </button>
        </div>
      </div>

      <!-- Loading -->
      <div class="loading-state" *ngIf="loading">
        <div class="loader-ring"></div>
        <p>Entraînement du modèle {{ method | uppercase }} sur vos données...</p>
      </div>

      <!-- Error -->
      <div class="error-state" *ngIf="!loading && error">
        <div class="error-icon">⚠️</div>
        <p>{{ error }}</p>
        <small>Vérifiez que Flask est lancé sur le port 5000</small>
        <button (click)="loadPrediction()">Réessayer</button>
      </div>

      <!-- Content -->
      <div class="content" *ngIf="!loading && !error && data">

        <!-- Stats row -->
        <div class="stats-row">
          <div class="method-badge">
            <span>🤖</span>
            Modèle : <strong>{{ data.method }}</strong>
          </div>
          <div class="stat-card">
            <div class="stat-val">{{ formatVal(avgActual) }}</div>
            <div class="stat-lbl">CA moyen historique</div>
          </div>
          <div class="stat-card accent">
            <div class="stat-val">{{ formatVal(avgForecast) }}</div>
            <div class="stat-lbl">CA moyen prévu</div>
          </div>
          <div class="stat-card" [class.positive]="trend > 0" [class.negative]="trend < 0">
            <div class="stat-val">{{ trend > 0 ? '+' : '' }}{{ trend }}%</div>
            <div class="stat-lbl">Tendance prévue</div>
          </div>
          <div class="stat-card">
            <div class="stat-val">{{ forecastCount }}</div>
            <div class="stat-lbl">Mois prévus</div>
          </div>
        </div>

        <!-- Chart -->
        <div class="chart-card">
          <div class="chart-header">
            <h3>Évolution du Chiffre d'Affaires HT</h3>
            <div class="chart-legend">
              <span class="leg-item"><span class="leg-dot navy"></span> Réel</span>
              <span class="leg-item"><span class="leg-dot teal"></span> Prévu</span>
              <span class="leg-item"><span class="leg-area"></span> Intervalle confiance</span>
            </div>
          </div>
          <canvas #chartCanvas height="180"></canvas>
        </div>

        <!-- Table + Top products -->
        <div class="forecast-section">
          <div class="forecast-card">
            <h3>📅 Prévisions Détaillées</h3>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Mois</th>
                    <th>CA Réel</th>
                    <th>CA Prévu</th>
                    <th>Borne basse</th>
                    <th>Borne haute</th>
                    <th>Statut</th>
                  </tr>
                </thead>
                <tbody>
                  <tr *ngFor="let row of data.data" [class.forecast-row]="row.is_forecast">
                    <td class="date-cell">{{ row.label }}</td>
                    <td>{{ row.actual !== null ? formatVal(row.actual) : '—' }}</td>
                    <td class="pred-val">{{ formatVal(row.predicted) }}</td>
                    <td class="muted">{{ row.lower !== null ? formatVal(row.lower) : '—' }}</td>
                    <td class="muted">{{ row.upper !== null ? formatVal(row.upper) : '—' }}</td>
                    <td>
                      <span class="status-pill" [class.forecast]="row.is_forecast">
                        {{ row.is_forecast ? '🔮 Prévision' : '✅ Réel' }}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div class="products-card" *ngIf="topProducts.length">
            <h3>🏆 Top Produits — Prévision</h3>
            <div class="product-list">
              <div class="product-item" *ngFor="let p of topProducts; let i = index">
                <div class="product-rank">#{{ i+1 }}</div>
                <div class="product-info">
                  <div class="product-name">{{ p.produit }}</div>
                  <div class="product-sub">CA historique : {{ formatVal(p.ca_historique) }} TND</div>
                </div>
                <div class="product-pred">
                  <div class="pred-amount">{{ formatVal(p.prediction_next_month) }}</div>
                  <div class="pred-lbl">Mois prochain</div>
                </div>
                <div class="product-trend" [class.up]="p.tendance==='hausse'" [class.down]="p.tendance==='baisse'">
                  {{ p.tendance === 'hausse' ? '↗' : '↘' }}
                </div>
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  `,
  styles: [`
    .prediction-page {
      padding: 1.5rem 2rem; min-height: calc(100vh - 64px);
      background: var(--gray-light); display: flex; flex-direction: column; gap: 1.2rem;
    }
    .page-header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 1rem; }
    .header-left { display: flex; align-items: center; gap: 1rem; }
    .header-icon {
      width: 48px; height: 48px; border-radius: 12px; background: var(--navy);
      display: flex; align-items: center; justify-content: center; font-size: 1.4rem;
    }
    h1 { font-family: 'Playfair Display', serif; font-size: 1.5rem; color: var(--navy); margin: 0; }
    p { color: var(--gray); font-size: 0.78rem; margin: 0.2rem 0 0; }
    .header-controls { display: flex; align-items: flex-end; gap: 0.8rem; flex-wrap: wrap; }
    .control-group { display: flex; flex-direction: column; gap: 0.3rem; }
    .control-group label { font-size: 0.68rem; color: var(--gray); text-transform: uppercase; letter-spacing: 0.5px; font-weight: 700; }
    select {
      padding: 0.5rem 0.9rem; border: 1.5px solid var(--border);
      border-radius: 8px; background: white; color: var(--navy);
      font-size: 0.83rem; font-weight: 600; cursor: pointer; outline: none;
    }
    select:focus { border-color: var(--navy); }
    .btn-refresh {
      padding: 0.55rem 1.3rem; background: var(--navy); color: white;
      border: none; border-radius: 8px; cursor: pointer; font-size: 0.83rem;
      font-weight: 700; transition: all 0.2s; height: 36px;
    }
    .btn-refresh:hover:not(:disabled) { background: var(--teal); color: var(--navy); }
    .btn-refresh:disabled { opacity: 0.5; cursor: not-allowed; }

    .loading-state {
      display: flex; flex-direction: column; align-items: center;
      justify-content: center; padding: 4rem; gap: 1rem;
    }
    .loader-ring {
      width: 50px; height: 50px; border: 3px solid var(--border);
      border-top-color: var(--navy); border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    .loading-state p { color: var(--gray); font-size: 0.9rem; }

    .error-state {
      text-align: center; padding: 3rem; background: white;
      border-radius: 14px; border: 1px solid var(--border);
    }
    .error-icon { font-size: 2.5rem; margin-bottom: 0.8rem; }
    .error-state p { color: var(--coral); font-weight: 700; margin-bottom: 0.5rem; }
    .error-state small { color: var(--gray); display: block; margin-bottom: 1rem; }
    .error-state button {
      padding: 0.5rem 1.5rem; background: var(--navy); color: white;
      border: none; border-radius: 8px; cursor: pointer; font-size: 0.85rem;
    }

    .stats-row { display: flex; align-items: center; gap: 1rem; flex-wrap: wrap; }
    .method-badge {
      display: flex; align-items: center; gap: 0.5rem;
      padding: 0.6rem 1.2rem;
      background: rgba(30,42,120,0.06); border: 1px solid rgba(30,42,120,0.12);
      border-radius: 10px; font-size: 0.82rem; color: var(--navy);
    }
    .stat-card {
      flex: 1; min-width: 130px; padding: 0.9rem 1.2rem;
      background: white; border-radius: 12px; border: 1px solid var(--border);
      box-shadow: var(--shadow);
    }
    .stat-card.accent { border-top: 3px solid var(--teal); }
    .stat-card.positive { border-top: 3px solid #27ae60; }
    .stat-card.negative { border-top: 3px solid var(--coral); }
    .stat-val { font-size: 1.3rem; font-weight: 800; color: var(--navy); }
    .stat-lbl { font-size: 0.68rem; color: var(--gray); text-transform: uppercase; letter-spacing: 0.5px; margin-top: 0.2rem; }

    .chart-card {
      background: white; border-radius: 14px; border: 1px solid var(--border);
      padding: 1.5rem; box-shadow: var(--shadow); max-height: 320px;
    }
    .chart-card canvas { max-height: 220px !important; }
    .chart-header {
      display: flex; justify-content: space-between; align-items: center;
      margin-bottom: 1rem; flex-wrap: wrap; gap: 0.5rem;
    }
    .chart-header h3 { color: var(--navy); font-size: 0.95rem; font-weight: 800; margin: 0; }
    .chart-legend { display: flex; gap: 1.2rem; }
    .leg-item { display: flex; align-items: center; gap: 0.4rem; font-size: 0.75rem; color: var(--gray); }
    .leg-dot { width: 10px; height: 10px; border-radius: 50%; }
    .leg-dot.navy { background: var(--navy); }
    .leg-dot.teal { background: var(--teal); }
    .leg-area { width: 20px; height: 10px; background: rgba(42,191,191,0.15); border-radius: 2px; }

    .forecast-section { display: grid; grid-template-columns: 1.6fr 1fr; gap: 1rem; }
    .forecast-card, .products-card {
      background: white; border-radius: 14px; border: 1px solid var(--border);
      padding: 1.5rem; box-shadow: var(--shadow);
    }
    .forecast-card h3, .products-card h3 { color: var(--navy); font-size: 0.92rem; font-weight: 800; margin: 0 0 1rem; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 0.82rem; }
    th {
      padding: 0.6rem 0.8rem; background: rgba(30,42,120,0.04);
      color: var(--navy); font-weight: 700; text-align: left;
      font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.5px;
      border-bottom: 2px solid var(--border);
    }
    td { padding: 0.55rem 0.8rem; border-bottom: 1px solid var(--border); color: var(--text-body); }
    tr.forecast-row { background: rgba(42,191,191,0.04); }
    tr.forecast-row td { font-weight: 600; }
    .date-cell { font-weight: 700; color: var(--navy); }
    .pred-val { color: var(--teal); font-weight: 800; }
    .muted { color: var(--gray); font-size: 0.78rem; }
    .status-pill {
      display: inline-block; padding: 0.2rem 0.6rem; border-radius: 10px;
      font-size: 0.68rem; font-weight: 700;
      background: rgba(30,42,120,0.08); color: var(--navy);
    }
    .status-pill.forecast { background: rgba(42,191,191,0.12); color: var(--teal); }

    .product-list { display: flex; flex-direction: column; gap: 0.7rem; }
    .product-item {
      display: flex; align-items: center; gap: 0.8rem;
      padding: 0.7rem 0.9rem; border-radius: 10px;
      border: 1px solid var(--border); transition: background 0.2s;
    }
    .product-item:hover { background: var(--gray-light); }
    .product-rank { font-size: 0.75rem; color: var(--gray); font-weight: 800; min-width: 24px; }
    .product-info { flex: 1; min-width: 0; }
    .product-name { font-size: 0.82rem; font-weight: 700; color: var(--navy); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .product-sub { font-size: 0.7rem; color: var(--gray); margin-top: 2px; }
    .product-pred { text-align: right; }
    .pred-amount { font-size: 0.9rem; font-weight: 800; color: var(--teal); }
    .pred-lbl { font-size: 0.65rem; color: var(--gray); }
    .product-trend { font-size: 1.3rem; }
    .product-trend.up { color: #27ae60; }
    .product-trend.down { color: var(--coral); }

    @media (max-width: 900px) {
      .forecast-section { grid-template-columns: 1fr; }
    }
  `]
})
export class PredictionComponent implements OnInit, AfterViewInit {
  @ViewChild('chartCanvas') chartCanvas!: ElementRef<HTMLCanvasElement>;

  data: any = null;
  topProducts: any[] = [];
  loading = false;
  error: string | null = null;
  method = 'arima';
  periods = 6;
  monthsBack = 12;
  private chart: any = null;

  constructor(private api: ApiService) {}

  ngOnInit() { this.loadPrediction(); }
  ngAfterViewInit() {}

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

  loadPrediction() {
    this.loading = true;
    this.error = null;
    this.data = null;

    this.api.getPrediction(this.periods, this.method, this.monthsBack).subscribe({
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
    this.api.getTopProductsPrediction().subscribe({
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
              borderColor: '#2ABFBF', backgroundColor: 'rgba(42,191,191,0.1)',
              borderWidth: 2.5, borderDash: [6, 3],
              pointBackgroundColor: '#2ABFBF', pointRadius: 5,
              tension: 0.4, fill: false
            },
            {
              label: 'Borne haute', data: uppers,
              borderColor: 'transparent', backgroundColor: 'rgba(42,191,191,0.12)',
              borderWidth: 0, pointRadius: 0, tension: 0.4, fill: '+1'
            },
            {
              label: 'Borne basse', data: lowers,
              borderColor: 'transparent', backgroundColor: 'rgba(42,191,191,0.12)',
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

  formatVal(val: number): string {
    if (val === null || val === undefined) return '—';
    if (val >= 1_000_000) return (val / 1_000_000).toFixed(2) + 'M';
    if (val >= 1_000) return (val / 1_000).toFixed(1) + 'K';
    return Math.round(val).toString();
  }
}