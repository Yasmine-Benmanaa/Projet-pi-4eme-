import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ImageAnalysisComponent } from './image-analysis/image-analysis.component';
import { TendancesComponent } from './tendances/tendances.component';
import { SuggestionsComponent } from './suggestions/suggestions.component';
import { ThemeService } from '../../services/theme.service';

type Tab = 'image' | 'tendances' | 'suggestions';

@Component({
  selector: 'app-intelligence',
  standalone: true,
  imports: [CommonModule, ImageAnalysisComponent, TendancesComponent, SuggestionsComponent],
  templateUrl: './intelligence.component.html',
  styleUrl: './intelligence.component.css'
})
export class IntelligenceComponent {
  activeTab: Tab = 'image';
  constructor(public theme: ThemeService) {}
  setTab(tab: Tab) { this.activeTab = tab; }
}