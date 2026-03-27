import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ApiService } from '../../services/api.service';
import { ThemeService } from '../../services/theme.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css'
})
export class DashboardComponent implements OnInit {
  embedUrl: SafeResourceUrl;
  loading = true;
  kpis: any = null;
  kpiLoading = true;
  kpiError = false;

  reco: any = null;
  recoLoading = true;
  recoTab: 'promo' | 'jamais' | 'rupture' = 'promo';

  private readonly EMBED_URL =
    'https://app.powerbi.com/reportEmbed' +
    '?reportId=42c7a74a-1c56-4909-bc9d-c7b98e506a58' +
    '&autoAuth=true' +
    '&ctid=604f1a96-cbe8-43f8-abbf-f8eaf5d85730';

  constructor(private sanitizer: DomSanitizer, private api: ApiService, public theme: ThemeService) {
    this.embedUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.EMBED_URL);
  }

  ngOnInit() {
    this.loadKpis();
    this.loadRecommendations();
  }

  loadKpis() {
    this.kpiLoading = true; this.kpiError = false;
    this.api.getKpiSummary().subscribe({
      next: (data) => { this.kpis = data; this.kpiLoading = false; },
      error: () => { this.kpiError = true; this.kpiLoading = false; }
    });
  }

  loadRecommendations() {
    this.recoLoading = true;
    this.api.getRecommendations().subscribe({
      next: (data) => { this.reco = data; this.recoLoading = false; },
      error: () => { this.recoLoading = false; }
    });
  }

  formatVal(val: number): string {
    if (!val && val !== 0) return '—';
    if (val >= 1_000_000) return (val / 1_000_000).toFixed(2) + 'M';
    if (val >= 1_000)     return (val / 1_000).toFixed(1) + 'K';
    return val.toFixed(0);
  }

  formatNb(val: number): string {
    if (!val && val !== 0) return '—';
    if (val >= 1_000) return (val / 1_000).toFixed(1) + 'K';
    return val.toString();
  }

  onLoad() { this.loading = false; }
}
