import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ApiService } from '../../services/api.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="dashboard-page">

      <!-- Header -->
      <div class="page-header">
        <div class="header-left">
          <div class="header-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="3" y="3" width="7" height="7" rx="1"/>
              <rect x="14" y="3" width="7" height="7" rx="1"/>
              <rect x="3" y="14" width="7" height="7" rx="1"/>
              <rect x="14" y="14" width="7" height="7" rx="1"/>
            </svg>
          </div>
          <div>
            <h1>Tableau de Bord</h1>
            <p>Analyse commerciale · Sougui.TN · Power BI Interactive</p>
          </div>
        </div>
        <div class="header-actions">
          <div class="badge-live">
            <span class="live-dot"></span>
            Données en direct
          </div>
          <a href="https://app.powerbi.com/groups/3c80f47f-2b02-4b96-acd4-fd71bd5c0aa0/reports/42c7a74a-1c56-4909-bc9d-c7b98e506a58"
             target="_blank" class="btn-powerbi">
            <svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14">
              <path d="M21 13v10h-21v-19h12v2h-10v15h17v-8h2zm3-12h-10.988l4.035 4-6.977 7.07 2.828 2.828 6.977-7.07 4.125 4.172v-11z"/>
            </svg>
            Ouvrir Power BI
          </a>
        </div>
      </div>

      <!-- KPI Bar -->
      <div class="kpi-bar">
        <ng-container *ngIf="kpiLoading">
          <div class="kpi-item" *ngFor="let i of [1,2,3,4]">
            <div class="kpi-icon skeleton-icon"></div>
            <div class="kpi-info">
              <div class="sk-val"></div>
              <div class="sk-lbl"></div>
            </div>
          </div>
        </ng-container>
        <ng-container *ngIf="!kpiLoading && kpis">
          <div class="kpi-item" [class.kpi-alert]="kpis.kpi_status?.ca === 'rouge'">
            <div class="kpi-icon teal">📊</div>
            <div class="kpi-info">
              <div class="kpi-val">{{ formatVal(kpis.total_revenue_ht) }}</div>
              <div class="kpi-lbl">CA HT (TND)</div>
            </div>
            <div class="kpi-badge" [class]="'badge-' + kpis.kpi_status?.ca">{{ kpis.kpi_status?.ca }}</div>
          </div>
          <div class="kpi-divider"></div>
          <div class="kpi-item">
            <div class="kpi-icon orange">🛒</div>
            <div class="kpi-info">
              <div class="kpi-val">{{ formatNb(kpis.nb_orders) }}</div>
              <div class="kpi-lbl">Commandes</div>
            </div>
          </div>
          <div class="kpi-divider"></div>
          <div class="kpi-item">
            <div class="kpi-icon coral">💰</div>
            <div class="kpi-info">
              <div class="kpi-val">{{ formatVal(kpis.total_revenue_ttc) }}</div>
              <div class="kpi-lbl">CA TTC (TND)</div>
            </div>
          </div>
          <div class="kpi-divider"></div>
          <div class="kpi-item" [class.kpi-alert]="kpis.kpi_status?.marge === 'rouge'">
            <div class="kpi-icon navy">📈</div>
            <div class="kpi-info">
              <div class="kpi-val">{{ kpis.taux_marge_pct }}%</div>
              <div class="kpi-lbl">Taux de Marge</div>
            </div>
            <div class="kpi-badge" [class]="'badge-' + kpis.kpi_status?.marge">{{ kpis.kpi_status?.marge }}</div>
          </div>
          <div class="kpi-divider"></div>
          <div class="kpi-item">
            <div class="kpi-icon purple">💸</div>
            <div class="kpi-info">
              <div class="kpi-val">{{ formatVal(kpis.total_marge) }}</div>
              <div class="kpi-lbl">Marge Totale</div>
            </div>
          </div>
        </ng-container>
        <div class="kpi-error" *ngIf="!kpiLoading && kpiError">
          ⚠️ Flask non connecté — <button (click)="loadKpis()">Réessayer</button>
        </div>
        <button class="refresh-btn" (click)="loadKpis()" *ngIf="!kpiLoading" title="Actualiser">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
            <path d="M23 4v6h-6M1 20v-6h6"/>
            <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
          </svg>
        </button>
      </div>

      <!-- RECOMMENDATIONS WIDGET -->
      <div class="reco-section" *ngIf="!recoLoading && reco">
        <div class="reco-tabs">
          <button class="reco-tab" [class.active]="recoTab === 'promo'" (click)="recoTab='promo'">
            🔥 À Promouvoir <span class="tab-badge orange">{{ reco.a_promouvoir?.length }}</span>
          </button>
          <button class="reco-tab" [class.active]="recoTab === 'jamais'" (click)="recoTab='jamais'">
            😴 Jamais Vendus <span class="tab-badge gray">{{ reco.jamais_vendus?.length }}</span>
          </button>
          <button class="reco-tab" [class.active]="recoTab === 'rupture'" (click)="recoTab='rupture'">
            🚨 Rupture Demandée <span class="tab-badge red">{{ reco.rupture_demandee?.length }}</span>
          </button>
          <button class="reco-refresh" (click)="loadRecommendations()" title="Actualiser">↺</button>
        </div>

        <div class="reco-list" *ngIf="recoTab === 'promo'">
          <div class="reco-hint">💡 Ces produits sont en stock mais ont moins de 5 ventes. Pensez à une promotion !</div>
          <div class="reco-card" *ngFor="let p of reco.a_promouvoir">
            <div class="reco-card-left">
              <div class="reco-emoji">📦</div>
              <div>
                <div class="reco-name">{{ p.nom }}</div>
                <div class="reco-cat">{{ p.categorie }}</div>
              </div>
            </div>
            <div class="reco-card-right">
              <div class="reco-stat orange">{{ p.nb_ventes }} ventes</div>
              <div class="reco-price">{{ p.prix | number:'1.2-2' }} TND</div>
            </div>
            <div class="reco-action orange">Promouvoir →</div>
          </div>
        </div>

        <div class="reco-list" *ngIf="recoTab === 'jamais'">
          <div class="reco-hint">😴 Ces produits n'ont jamais été vendus. Vérifiez leur visibilité ou retirez-les du catalogue.</div>
          <div class="reco-card" *ngFor="let p of reco.jamais_vendus">
            <div class="reco-card-left">
              <div class="reco-emoji">💤</div>
              <div>
                <div class="reco-name">{{ p.nom }}</div>
                <div class="reco-cat">{{ p.categorie }}</div>
              </div>
            </div>
            <div class="reco-card-right">
              <div class="reco-stat gray">0 ventes</div>
              <div class="reco-price">{{ p.prix | number:'1.2-2' }} TND</div>
            </div>
            <div class="reco-action gray">Revoir →</div>
          </div>
        </div>

        <div class="reco-list" *ngIf="recoTab === 'rupture'">
          <div class="reco-hint">🚨 Ces produits sont en rupture mais génèrent des réclamations. Réapprovisionnez vite !</div>
          <div class="reco-card" *ngFor="let p of reco.rupture_demandee">
            <div class="reco-card-left">
              <div class="reco-emoji">⚠️</div>
              <div>
                <div class="reco-name">{{ p.nom }}</div>
                <div class="reco-cat">{{ p.categorie }}</div>
              </div>
            </div>
            <div class="reco-card-right">
              <div class="reco-stat red">{{ p.nb_reclamations }} réclamations</div>
              <div class="reco-price">{{ p.prix | number:'1.2-2' }} TND</div>
            </div>
            <div class="reco-action red">Réapprovisionner →</div>
          </div>
        </div>
      </div>

      <div class="reco-loading" *ngIf="recoLoading">
        <div class="reco-skel" *ngFor="let i of [1,2,3]"></div>
      </div>

      <!-- Power BI Embed -->
      <div class="embed-wrapper">
        <div class="embed-container">
          <div class="embed-loading" *ngIf="loading">
            <div class="loading-inner">
              <div class="spinner"></div>
              <p>Chargement du dashboard Power BI...</p>
              <span>Connexion sécurisée · ESPRIT tenant</span>
            </div>
          </div>
          <iframe [src]="embedUrl" frameborder="0" allowFullScreen="true" (load)="onLoad()" [class.visible]="!loading"></iframe>
        </div>
      </div>

    </div>
  `,
  styles: [`
    .dashboard-page { padding: 1.5rem 2rem 2rem; height: calc(100vh - 64px); display: flex; flex-direction: column; gap: 1rem; background: var(--gray-light); overflow-y: auto; }
    .page-header { display: flex; align-items: center; justify-content: space-between; flex-shrink: 0; }
    .header-left { display: flex; align-items: center; gap: 1rem; }
    .header-icon { width: 48px; height: 48px; border-radius: 12px; background: var(--navy); display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(30,42,120,0.3); }
    .header-icon svg { width: 22px; height: 22px; color: var(--teal); }
    h1 { font-family: 'Playfair Display', serif; font-size: 1.6rem; color: var(--navy); margin: 0; }
    p { color: var(--gray); font-size: 0.78rem; margin: 0.2rem 0 0; }
    .header-actions { display: flex; align-items: center; gap: 1rem; }
    .badge-live { display: flex; align-items: center; gap: 0.5rem; padding: 0.45rem 1rem; background: rgba(42,191,191,0.08); border: 1px solid rgba(42,191,191,0.3); border-radius: 20px; font-size: 0.75rem; color: var(--teal); font-weight: 700; }
    .live-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--teal); box-shadow: 0 0 8px var(--teal); animation: pulse 2s infinite; }
    @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
    .btn-powerbi { display: flex; align-items: center; gap: 0.5rem; padding: 0.5rem 1.2rem; background: var(--navy); border-radius: 8px; color: #fff; font-size: 0.82rem; font-weight: 700; text-decoration: none; transition: all 0.2s; }
    .btn-powerbi:hover { background: var(--navy-light); transform: translateY(-1px); }
    .kpi-bar { display: flex; align-items: center; flex-wrap: wrap; background: var(--white); border-radius: 14px; padding: 1rem 1.5rem; gap: 0.5rem; box-shadow: var(--shadow); flex-shrink: 0; border: 1px solid var(--border); min-height: 80px; position: relative; }
    .kpi-item { display: flex; align-items: center; gap: 0.9rem; flex: 1; min-width: 150px; padding: 0.4rem 0.8rem; border-radius: 8px; transition: background 0.2s; }
    .kpi-item:hover { background: rgba(30,42,120,0.03); }
    .kpi-item.kpi-alert { background: rgba(192,57,43,0.04); }
    .kpi-icon { width: 42px; height: 42px; border-radius: 10px; display: flex; align-items: center; justify-content: center; font-size: 1.1rem; flex-shrink: 0; }
    .kpi-icon.teal { background: rgba(42,191,191,0.12); } .kpi-icon.orange { background: rgba(230,126,34,0.12); } .kpi-icon.coral { background: rgba(192,57,43,0.12); } .kpi-icon.navy { background: rgba(30,42,120,0.08); } .kpi-icon.purple { background: rgba(100,60,180,0.10); }
    .kpi-val { font-size: 1.35rem; font-weight: 800; color: var(--navy); line-height: 1; }
    .kpi-lbl { font-size: 0.68rem; color: var(--gray); margin-top: 0.2rem; text-transform: uppercase; letter-spacing: 0.5px; }
    .kpi-badge { padding: 0.18rem 0.6rem; border-radius: 10px; font-size: 0.65rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; flex-shrink: 0; }
    .badge-vert { background: rgba(46,204,113,0.12); color: #27ae60; } .badge-jaune { background: rgba(241,196,15,0.15); color: #d68910; } .badge-rouge { background: rgba(192,57,43,0.12); color: var(--coral); }
    .kpi-divider { width: 1px; height: 44px; background: var(--border); flex-shrink: 0; }
    .skeleton-icon { background: #e8eaf0; border-radius: 10px; animation: shimmer 1.5s infinite; }
    .sk-val { height: 22px; width: 80px; background: #e8eaf0; border-radius: 4px; margin-bottom: 6px; animation: shimmer 1.5s infinite; }
    .sk-lbl { height: 10px; width: 55px; background: #e8eaf0; border-radius: 4px; animation: shimmer 1.5s infinite; }
    @keyframes shimmer { 0%,100%{opacity:1} 50%{opacity:0.4} }
    .kpi-error { color: var(--coral); font-size: 0.82rem; display: flex; align-items: center; gap: 0.5rem; }
    .kpi-error button { padding: 0.25rem 0.7rem; border: 1px solid var(--coral); border-radius: 6px; background: transparent; color: var(--coral); cursor: pointer; font-size: 0.78rem; }
    .refresh-btn { margin-left: auto; width: 34px; height: 34px; border-radius: 8px; border: 1px solid var(--border); background: transparent; cursor: pointer; display: flex; align-items: center; justify-content: center; color: var(--gray); transition: all 0.2s; flex-shrink: 0; }
    .refresh-btn:hover { border-color: var(--navy); color: var(--navy); }

    /* RECOMMENDATIONS */
    .reco-section { background: var(--white); border-radius: 14px; border: 1px solid var(--border); box-shadow: var(--shadow); flex-shrink: 0; overflow: hidden; }
    .reco-tabs { display: flex; align-items: center; border-bottom: 1px solid var(--border); padding: 0 1rem; background: #fafbff; }
    .reco-tab { display: flex; align-items: center; gap: 0.5rem; padding: 0.75rem 1.2rem; border: none; background: transparent; cursor: pointer; font-size: 0.82rem; font-weight: 600; color: var(--gray); border-bottom: 2px solid transparent; margin-bottom: -1px; transition: all 0.2s; }
    .reco-tab:hover { color: var(--navy); }
    .reco-tab.active { color: var(--navy); border-bottom-color: var(--navy); }
    .tab-badge { padding: 0.1rem 0.45rem; border-radius: 10px; font-size: 0.65rem; font-weight: 800; }
    .tab-badge.orange { background: rgba(230,126,34,0.12); color: #e67e22; }
    .tab-badge.gray { background: rgba(100,100,100,0.1); color: #666; }
    .tab-badge.red { background: rgba(192,57,43,0.12); color: #c0392b; }
    .reco-refresh { margin-left: auto; border: none; background: transparent; cursor: pointer; font-size: 1.1rem; color: var(--gray); padding: 0.5rem; border-radius: 6px; transition: all 0.2s; }
    .reco-refresh:hover { color: var(--navy); transform: rotate(180deg); }
    .reco-list { padding: 0.75rem 1rem; display: flex; flex-direction: column; gap: 0.4rem; max-height: 220px; overflow-y: auto; }
    .reco-hint { font-size: 0.76rem; color: var(--gray); padding: 0.4rem 0.6rem; background: rgba(42,191,191,0.06); border-radius: 6px; margin-bottom: 0.3rem; }
    .reco-card { display: flex; align-items: center; gap: 1rem; padding: 0.55rem 0.8rem; border-radius: 8px; border: 1px solid var(--border); background: #fafbff; transition: all 0.15s; }
    .reco-card:hover { border-color: var(--navy); background: #fff; transform: translateX(2px); }
    .reco-card-left { display: flex; align-items: center; gap: 0.7rem; flex: 1; min-width: 0; }
    .reco-emoji { font-size: 1.2rem; flex-shrink: 0; }
    .reco-name { font-size: 0.82rem; font-weight: 700; color: var(--navy); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 200px; }
    .reco-cat { font-size: 0.68rem; color: var(--gray); margin-top: 1px; }
    .reco-card-right { display: flex; flex-direction: column; align-items: flex-end; flex-shrink: 0; }
    .reco-stat { font-size: 0.75rem; font-weight: 700; }
    .reco-stat.orange { color: #e67e22; } .reco-stat.gray { color: #999; } .reco-stat.red { color: #c0392b; }
    .reco-price { font-size: 0.7rem; color: var(--gray); }
    .reco-action { font-size: 0.7rem; font-weight: 700; flex-shrink: 0; padding: 0.25rem 0.6rem; border-radius: 6px; cursor: pointer; }
    .reco-action.orange { color: #e67e22; background: rgba(230,126,34,0.1); }
    .reco-action.gray { color: #888; background: rgba(100,100,100,0.08); }
    .reco-action.red { color: #c0392b; background: rgba(192,57,43,0.1); }
    .reco-loading { display: flex; gap: 0.5rem; flex-shrink: 0; }
    .reco-skel { flex: 1; height: 56px; background: #e8eaf0; border-radius: 10px; animation: shimmer 1.5s infinite; }

    /* Embed */
    .embed-wrapper { flex: 1; min-height: 300px; }
    .embed-container { width: 100%; height: 100%; position: relative; border-radius: 14px; overflow: hidden; border: 1px solid var(--border); box-shadow: var(--shadow-lg); background: #fff; }
    iframe { width: 100%; height: 100%; border: none; opacity: 0; transition: opacity 0.5s ease; }
    iframe.visible { opacity: 1; }
    .embed-loading { position: absolute; inset: 0; background: linear-gradient(135deg, var(--navy) 0%, var(--navy-light) 100%); display: flex; align-items: center; justify-content: center; z-index: 1; }
    .loading-inner { text-align: center; }
    .spinner { width: 44px; height: 44px; margin: 0 auto 1rem; border: 3px solid rgba(255,255,255,0.15); border-top-color: var(--teal); border-radius: 50%; animation: spin 0.8s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
    .embed-loading p { color: #fff; font-size: 0.9rem; font-weight: 600; margin-bottom: 0.3rem; }
    .embed-loading span { color: rgba(255,255,255,0.45); font-size: 0.75rem; }
  `]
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

  constructor(private sanitizer: DomSanitizer, private api: ApiService) {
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
