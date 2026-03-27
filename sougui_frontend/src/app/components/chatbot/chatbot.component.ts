import { Component, ElementRef, ViewChild, AfterViewChecked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';
import { ThemeService } from '../../services/theme.service';

interface Message {
  role: 'user' | 'assistant';
  text: string;
  sql?: string;
  data?: any[];
  recommendation?: string;
  loading?: boolean;
  error?: string;
}

@Component({
  selector: 'app-chatbot',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './chatbot.component.html',
  styleUrl: './chatbot.component.css'
})
export class ChatbotComponent implements AfterViewChecked {
  @ViewChild('messagesContainer') private msgContainer!: ElementRef;

  messages: Message[] = [];
  inputText = '';
  isLoading = false;

  /** Clés des questions — le getter les traduit automatiquement selon la langue active */
  private readonly SUGGESTION_KEYS = [
    'chat.q1','chat.q2','chat.q3','chat.q4','chat.q5','chat.q6','chat.q7',
    'chat.q8','chat.q9','chat.q10','chat.q11','chat.q12','chat.q13','chat.q14',
  ];

  /** Traduit automatiquement quand theme.lang change */
  get suggestions(): string[] {
    return this.SUGGESTION_KEYS.map(k => this.theme.t(k));
  }

  get capabilities() {
    return [
      { label: this.theme.t('chat.cap1'), color: '#FF9975' },
      { label: this.theme.t('chat.cap2'), color: '#E67E22' },
      { label: this.theme.t('chat.cap3'), color: '#C0392B' },
      { label: this.theme.t('chat.cap4'), color: '#1E2A78' },
      { label: this.theme.t('chat.cap5'), color: '#2ecc71' },
    ];
  }

  constructor(private api: ApiService, public theme: ThemeService) {}

  ngAfterViewChecked() { this.scrollToBottom(); }

  useSuggestion(s: string) { this.inputText = s; this.send(); }

  onEnter(e: Event) {
    const ke = e as KeyboardEvent;
    if (!ke.shiftKey) { e.preventDefault(); this.send(); }
  }

  send() {
    const q = this.inputText.trim();
    if (!q || this.isLoading) return;

    this.messages.push({ role: 'user', text: q });
    this.inputText = '';
    this.isLoading = true;

    const assistantMsg: Message = { role: 'assistant', text: '', loading: true };
    this.messages.push(assistantMsg);

    this.api.sendMessage(q).subscribe({
      next: (res) => {
        assistantMsg.loading = false;
        assistantMsg.text = res.interpretation || this.theme.t('chat.default_res');
        assistantMsg.sql = res.sql;
        assistantMsg.data = res.data;
        assistantMsg.recommendation = res.recommendation;
        if (res.error) assistantMsg.error = res.error;
        this.isLoading = false;
      },
      error: () => {
        assistantMsg.loading = false;
        assistantMsg.error = this.theme.t('chat.error');
        this.isLoading = false;
      }
    });
  }

  getColumns(data: any[]): string[] {
    if (!data?.length) return [];
    return Object.keys(data[0]);
  }

  /** Traduit le nom de colonne selon la langue active via ThemeService */
  formatColumnName(col: string): string {
    const key = `col.${col.toLowerCase()}`;
    const translated = this.theme.t(key);
    // Si la clé existe dans les traductions, retourner la traduction
    if (translated !== key) return translated;
    // Sinon fallback : capitaliser les mots
    return col.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }

  isNumericCol(col: string): boolean {
    const c = col.toLowerCase();
    return ['ca', 'montant', 'prix', 'total', 'revenu', 'marge', 'chiffre'].some(k => c.includes(k));
  }

  formatCellValue(col: string, value: any): string {
    if (value === null || value === undefined) return '—';
    if (this.isNumericCol(col) && !isNaN(Number(value))) {
      return Number(value).toLocaleString('fr-TN', { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + ' TND';
    }
    if (typeof value === 'number' || (!isNaN(Number(value)) && value !== '')) {
      const n = Number(value);
      if (Number.isInteger(n)) return n.toLocaleString('fr-TN');
      return n.toLocaleString('fr-TN', { minimumFractionDigits: 0, maximumFractionDigits: 3 });
    }
    return String(value);
  }

  private scrollToBottom() {
    try { this.msgContainer.nativeElement.scrollTop = this.msgContainer.nativeElement.scrollHeight; } catch {}
  }
}
