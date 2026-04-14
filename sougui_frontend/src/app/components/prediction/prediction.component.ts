import { Component, OnInit, OnDestroy, ElementRef, ViewChild, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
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
  @ViewChild('chartCanvas') chartCanvas!: ElementRef<HTMLCanvasElement>;

  data: any = null;
  topProducts: any[] = [];
  loading = false;
  error: string | null = null;
  method = 'arima';
  periods = 6;
  monthsBack = 12;
  private chart: any = null;
  private destroy$ = new Subject<void>();

  constructor(private api: ApiService, public theme: ThemeService) {}

  ngOnInit() { this.loadPrediction(); }
  ngAfterViewInit() {}

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
    if (this.chart) { this.chart.destroy(); this.chart = null; }
  }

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

  formatVal(val: number): string {
    if (val === null || val === undefined) return '—';
    if (val >= 1_000_000) return (val / 1_000_000).toFixed(2) + 'M';
    if (val >= 1_000) return (val / 1_000).toFixed(1) + 'K';
    return Math.round(val).toString();
  }
}
