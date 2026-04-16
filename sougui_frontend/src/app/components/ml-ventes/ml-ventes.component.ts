import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { ThemeService } from '../../services/theme.service';

@Component({
  selector: 'app-ml-ventes',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './ml-ventes.component.html',
  styleUrl: './ml-ventes.component.css'
})
export class MlVentesComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  // ── Calendrier Promo (KMeans) ─────────────────────────────────────────────
  calendrierData: any = null;
  calendrierLoading   = false;
  calendrierError: string | null = null;

  constructor(public api: ApiService, public theme: ThemeService) {}

  ngOnInit() {
    this.loadCalendrier();
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ── Loader ────────────────────────────────────────────────────────────────

  loadCalendrier() {
    this.calendrierLoading = true;
    this.calendrierError   = null;
    this.api.getCalendrierPromo()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => { this.calendrierData = res; this.calendrierLoading = false; },
        error: (e)  => { this.calendrierError = e?.error?.error || 'Erreur backend'; this.calendrierLoading = false; }
      });
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  get moisHauteSaison(): any[] {
    return this.calendrierData?.mois?.filter((m: any) => m.saison_label === '🔥 Haute Saison') || [];
  }

  get prochainMoisLabel(): string {
    const now = new Date();
    const mois = this.calendrierData?.mois;
    if (!mois) return '—';
    const found = mois.find((m: any) => m.month === now.getMonth() + 1);
    return found?.saison_label || '—';
  }
}