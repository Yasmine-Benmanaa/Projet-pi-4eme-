import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../../services/api.service';
import { ThemeService } from '../../../services/theme.service';

@Component({
  selector: 'app-tendances',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './tendances.component.html',
  styleUrl: './tendances.component.css'
})
export class TendancesComponent implements OnInit {

  tendancesLoading = false;
  tendancesResult: any = null;
  tendancesError: string | null = null;

  constructor(private api: ApiService, public theme: ThemeService) {}

  ngOnInit() { this.loadTendances(); }

  loadTendances() {
    if (this.tendancesLoading) return;
    this.tendancesLoading = true;
    this.tendancesError   = null;

    this.api.getTendances().subscribe({
      next: (res) => { this.tendancesResult = res; this.tendancesLoading = false; },
      error: (err) => {
        this.tendancesError   = err.error?.error || this.theme.t('ia.trends.error_default');
        this.tendancesLoading = false;
      }
    });
  }
}

