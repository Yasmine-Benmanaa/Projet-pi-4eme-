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

  // ── Mapping couleurs saisons ──────────────────────────────────────────────
  private readonly SAISON_COLORS: Record<string, string> = {
    'Haute Saison':     '#E53E3E',
    'Evenement Special':'#D69E2E',
    'Saison Normale':   '#3182CE',
    'Basse Saison':     '#718096',
    'Cluster 2':        '#9F7AEA',
  };

  // ── Fêtes à fort impact ───────────────────────────────────────────────────
  private readonly HIGH_IMPACT = ['Debut Ramadan', 'Aid al-Fitr', 'Aid al-Adha'];

  constructor(public api: ApiService, public theme: ThemeService) {}

  ngOnInit() { this.loadCalendrier(); }

  ngOnDestroy() { this.destroy$.next(); this.destroy$.complete(); }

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
    return this.calendrierData?.mois?.filter((m: any) => m.saison_label === 'Haute Saison') || [];
  }

  /** Saison du mois courant selon le mois calendaire */
  get prochainMoisLabel(): string {
    const mois = this.calendrierData?.mois;
    if (!mois) return '—';
    const now = new Date();
    const currentMonth = now.getMonth() + 1; // 1-12
    const found = mois.find((m: any) => m.month === currentMonth);
    return found?.saison_label || '—';
  }

  /** Retourne la couleur KMeans pour une saison */
  getSaisonColor(label: string): string {
    return this.SAISON_COLORS[label] || '#4A5568';
  }

  /** Indique si une fête a un fort impact commercial */
  isHighImpact(label: string): boolean {
    return this.HIGH_IMPACT.includes(label);
  }

  /** Vérifie si un mois correspond au mois courant */
  isCurrentMonth(m: any): boolean {
    const now = new Date();
    return m.month === (now.getMonth() + 1) && m.year === now.getFullYear();
  }

  /** Formate une date grégorienne ISO en format lisible */
  formatGreg(dateStr: string): string {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('fr-TN', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  }
}
