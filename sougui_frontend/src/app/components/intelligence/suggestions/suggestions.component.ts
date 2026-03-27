import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../../services/api.service';
import { ThemeService } from '../../../services/theme.service';

@Component({
  selector: 'app-suggestions',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './suggestions.component.html',
  styleUrl: './suggestions.component.css'
})
export class SuggestionsComponent implements OnInit {

  suggestionsLoading = false;
  suggestionsResult: any = null;
  suggestionsError: string | null = null;

  constructor(private api: ApiService, public theme: ThemeService) {}

  ngOnInit() { this.loadSuggestions(); }

  loadSuggestions() {
    if (this.suggestionsLoading) return;
    this.suggestionsLoading = true;
    this.suggestionsError   = null;

    this.api.getSuggestions().subscribe({
      next: (res) => { this.suggestionsResult = res; this.suggestionsLoading = false; },
      error: (err) => {
        this.suggestionsError   = err.error?.error || this.theme.t('ia.sug.error_default');
        this.suggestionsLoading = false;
      }
    });
  }

  getScoreColor(score: number): string {
    if (score >= 75) return '#FF9975';
    if (score >= 50) return '#E67E22';
    return '#C0392B';
  }
}

