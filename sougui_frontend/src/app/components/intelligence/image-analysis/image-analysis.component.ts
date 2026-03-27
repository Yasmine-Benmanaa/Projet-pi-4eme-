import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../../services/api.service';
import { ThemeService } from '../../../services/theme.service';

@Component({
  selector: 'app-image-analysis',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './image-analysis.component.html',
  styleUrl: './image-analysis.component.css'
})
export class ImageAnalysisComponent {

  selectedFile: File | null = null;
  previewUrl: string | null = null;
  isDragging = false;
  imageLoading = false;
  imageResult: any = null;
  imageError: string | null = null;
  nomProduit: string = '';

  constructor(private api: ApiService, public theme: ThemeService) {}

  onDragOver(e: DragEvent) {
    e.preventDefault();
    this.isDragging = true;
  }

  onDrop(e: DragEvent) {
    e.preventDefault();
    this.isDragging = false;
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith('image/')) this.loadFile(file);
  }

  onFileSelected(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (file) this.loadFile(file);
  }

  loadFile(file: File) {
    this.selectedFile = file;
    this.imageResult  = null;
    this.imageError   = null;
    const reader = new FileReader();
    reader.onload = (ev) => { this.previewUrl = ev.target?.result as string; };
    reader.readAsDataURL(file);
  }

  analyseImage() {
    if (!this.selectedFile) return;
    this.imageLoading = true;
    this.imageError   = null;
    this.imageResult  = null;

    this.api.analyseImage(this.selectedFile, this.nomProduit).subscribe({
      next: (res) => { this.imageResult = res; this.imageLoading = false; },
      error: (err) => {
        this.imageError   = err.error?.error || this.theme.t('ia.image.error_default');
        this.imageLoading = false;
      }
    });
  }

  getScoreColor(score: number): string {
    if (score >= 75) return '#FF9975';
    if (score >= 50) return '#E67E22';
    return '#C0392B';
  }

  getPredIcon(niveau: string): string {
    const map: Record<string, string> = {
      'faible':     'fa-arrow-trend-down',
      'moyen':      'fa-chart-bar',
      'élevé':      'fa-arrow-trend-up',
      'très élevé': 'fa-rocket'
    };
    return map[niveau] || 'fa-chart-bar';
  }
}

