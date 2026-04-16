import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { ThemeService } from '../../services/theme.service';

type DecisionalTab = 'sante' | 'reappro' | 'whatif';

@Component({
  selector: 'app-decisional',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './decisional.component.html',
  styleUrl: './decisional.component.css',
})
export class DecisionalComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  private readonly enExactMap: Record<string, string> = {
    'Toutes': 'All',
    'Bijoux': 'Jewelry',
    'Céramiques': 'Ceramics',
    'Textiles': 'Textiles',
    'Shop': 'Shop',
    'Maroquinerie': 'Leather goods',
    'Très favorable': 'Very favorable',
    'Favorable': 'Favorable',
    'Neutre': 'Neutral',
    'Défavorable': 'Unfavorable',
    'Très défavorable': 'Very unfavorable',
    'Historique': 'Historical',
    'Moyenne mobile': 'Moving average'
  };

  activeTab: DecisionalTab = 'sante';

  // ── Santé Commerciale ─────────────────────────────────────────────────────
  santeData: any = null;
  santeLoading = false;
  santeError: string | null = null;

  // ── Prévision Réappro ─────────────────────────────────────────────────────
  reapproData: any = null;
  reapproLoading = false;
  reapproError: string | null = null;
  reapproTop = 25;

  // ── Simulateur What-If ───────────────────────────────────────────────────
  whatifData: any = null;
  whatifLoading = false;
  whatifError: string | null = null;
  whatifCategorie = 'Toutes';
  whatifVariation = -10;
  whatifPeriods = 3;
  categories = ['Toutes', 'Bijoux', 'Céramiques', 'Textiles', 'Shop', 'Maroquinerie'];

  constructor(public api: ApiService, public theme: ThemeService) {}

  ngOnInit() { this.loadSante(); }
  ngOnDestroy() { this.destroy$.next(); this.destroy$.complete(); }

  setTab(tab: DecisionalTab) {
    this.activeTab = tab;
    if (tab === 'sante'   && !this.santeData)    this.loadSante();
    if (tab === 'reappro' && !this.reapproData)  this.loadReappro();
  }

  loadSante() {
    this.santeLoading = true; this.santeError = null;
    this.api.getSanteCommerciale().pipe(takeUntil(this.destroy$)).subscribe({
      next: (r) => { this.santeData = r; this.santeLoading = false; },
      error: (e) => { this.santeError = e?.error?.error || 'Erreur backend'; this.santeLoading = false; },
    });
  }

  loadReappro() {
    this.reapproLoading = true; this.reapproError = null;
    this.api.getForecastReappro(this.reapproTop).pipe(takeUntil(this.destroy$)).subscribe({
      next: (r) => { this.reapproData = r; this.reapproLoading = false; },
      error: (e) => { this.reapproError = e?.error?.error || 'Erreur backend'; this.reapproLoading = false; },
    });
  }

  runWhatIf() {
    this.whatifLoading = true; this.whatifError = null; this.whatifData = null;
    this.api.simulateWhatIf(this.whatifCategorie, this.whatifVariation, this.whatifPeriods)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (r) => { this.whatifData = r; this.whatifLoading = false; },
        error: (e) => { this.whatifError = e?.error?.error || 'Erreur backend'; this.whatifLoading = false; },
      });
  }

  getUrgenceClass(u: string): string {
    if (u?.startsWith('🔴')) return 'badge-urgent';
    if (u?.startsWith('🟠')) return 'badge-prioritaire';
    if (u?.startsWith('🟡')) return 'badge-surveiller';
    return 'badge-ok';
  }

  formatCa(v: number): string {
    if (v >= 1_000_000) return (v / 1_000_000).toFixed(1) + ' M';
    if (v >= 1_000)     return (v / 1_000).toFixed(1) + ' K';
    return v.toFixed(0);
  }

  get scoreArcDeg(): number {
    return ((this.santeData?.score || 0) / 100) * 180;
  }

  categoryLabel(value: string): string {
    return this.tr(value);
  }

  uiStatusLabel(value: string): string {
    return this.tr(value);
  }

  uiIndicatorName(value: string): string {
    return this.tr(value);
  }

  uiTrend(value: string): string {
    return this.tr(value);
  }

  uiUrgence(value: string): string {
    return this.tr(value);
  }

  uiAction(value: string): string {
    return this.tr(value);
  }

  uiElasticiteLabel(value: string): string {
    return this.tr(value);
  }

  uiWhatifReco(value: string): string {
    return this.tr(value);
  }

  uiSource(value: string): string {
    return this.tr(value);
  }

  private tr(value: string): string {
    if (!value || this.theme.lang === 'fr') return value;

    if (this.enExactMap[value]) return this.enExactMap[value];

    const replacements: Array<[string, string]> = [
      ['🔴 Urgent', '🔴 Urgent'],
      ['🟠 Prioritaire', '🟠 Priority'],
      ['🟡 Surveiller', '🟡 Monitor'],
      ['✅ Stable', '✅ Stable'],
      ['Augmentation', 'Increase'],
      ['Diminution', 'Decrease'],
      ['Stagnation', 'Stagnation'],
      ['prix', 'price'],
      ['volume', 'volume'],
      ['marge', 'margin'],
      ['recommandé', 'recommended'],
      ['recommandee', 'recommended'],
      ['réapprovisionner', 'restock'],
      ['Réapprovisionner', 'Restock'],
      ['maintenir', 'maintain'],
      ['Maintenir', 'Maintain']
    ];

    return replacements.reduce((acc, [fr, en]) => acc.replaceAll(fr, en), value);
  }
}
