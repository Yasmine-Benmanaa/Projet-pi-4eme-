import { Component, ElementRef, ViewChild, AfterViewChecked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';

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
  template: `
    <div class="chat-page">

      <!-- Sidebar -->
      <aside class="chat-sidebar">
        <div class="sidebar-header">
          <div class="sidebar-icon">🤖</div>
          <div>
            <div class="sidebar-title">Assistant IA</div>
            <div class="sidebar-sub">Groq · LLaMA 3.3 70B</div>
          </div>
        </div>

        <div class="section-label">Questions suggérées</div>
        <div class="suggestions">
          <button class="suggestion" *ngFor="let s of suggestions" (click)="useSuggestion(s)">
            <span class="suggestion-arrow">›</span>
            {{ s }}
          </button>
        </div>

        <div class="section-label" style="margin-top:1.5rem">Capacités analytiques</div>
        <div class="capabilities">
          <div class="capability" *ngFor="let c of capabilities">
            <div class="cap-dot" [style.background]="c.color"></div>
            <span>{{ c.label }}</span>
          </div>
        </div>

        <div class="sidebar-footer">
          <div class="footer-badge">
            <span>🗄️</span>
            <span>SOUGUI-DW · PostgreSQL</span>
          </div>
        </div>
      </aside>

      <!-- Chat Main -->
      <div class="chat-main">

        <!-- Header -->
        <div class="chat-header">
          <div class="chat-avatar">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="22" height="22">
              <circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/>
            </svg>
          </div>
          <div>
            <div class="chat-title">Assistant Décisionnel IA — Sougui.TN</div>
            <div class="chat-subtitle">Posez vos questions en français · SQL généré automatiquement · Données réelles</div>
          </div>
          <div class="header-status">
            <span class="status-pill">
              <span class="status-dot"></span> En ligne
            </span>
          </div>
        </div>

        <!-- Messages -->
        <div class="messages" #messagesContainer>

          <!-- Welcome -->
          <div class="welcome" *ngIf="messages.length === 0">
            <div class="welcome-logo">◈</div>
            <h2>Bonjour, Malek ! 👋</h2>
            <p>Je suis votre assistant BI connecté au Data Warehouse de <strong>Sougui.TN</strong>. Posez-moi une question sur vos ventes, commandes, livraisons ou réclamations.</p>
            <div class="welcome-chips">
              <span class="chip" *ngFor="let s of suggestions.slice(0,3)" (click)="useSuggestion(s)">{{ s }}</span>
            </div>
          </div>

          <div *ngFor="let m of messages" class="message" [class]="m.role">

            <div class="msg-avatar" *ngIf="m.role === 'assistant'">◈</div>

            <div class="msg-bubble" *ngIf="m.role === 'user'">{{ m.text }}</div>

            <div class="msg-content" *ngIf="m.role === 'assistant'">
              <div class="msg-loading" *ngIf="m.loading">
                <span></span><span></span><span></span>
                <small>Génération SQL en cours...</small>
              </div>

              <div class="msg-error" *ngIf="m.error && !m.loading">
                ⚠️ {{ m.error }}
              </div>

              <div *ngIf="!m.loading">
                <div class="msg-text">{{ m.text }}</div>

                <div class="msg-sql" *ngIf="m.sql">
                  <div class="sql-header">
                    <span class="sql-label">SQL GÉNÉRÉ</span>
                    <span class="sql-badge">PostgreSQL</span>
                  </div>
                  <pre>{{ m.sql }}</pre>
                </div>

                <div class="msg-table" *ngIf="m.data && m.data.length > 0">
                  <div class="table-header">
                    <span>Résultats</span>
                    <span class="table-count">{{ m.data.length }} ligne{{ m.data.length > 1 ? 's' : '' }}</span>
                  </div>
                  <div class="table-wrap">
                    <table>
                      <thead>
                        <tr><th *ngFor="let col of getColumns(m.data)">{{ col }}</th></tr>
                      </thead>
                      <tbody>
                        <tr *ngFor="let row of m.data.slice(0, 10)">
                          <td *ngFor="let col of getColumns(m.data)">{{ row[col] }}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <div class="table-more" *ngIf="m.data.length > 10">
                    + {{ m.data.length - 10 }} lignes non affichées
                  </div>
                </div>

                <div class="msg-recommendation" *ngIf="m.recommendation">
                  <div class="rec-header">💡 Recommandation</div>
                  <p>{{ m.recommendation }}</p>
                </div>
              </div>
            </div>

          </div>
        </div>

        <!-- Input -->
        <div class="chat-input-area">
          <div class="input-wrapper">
            <textarea
              [(ngModel)]="inputText"
              placeholder="Posez une question sur vos données... ex: Quel est le CA total par catégorie ?"
              (keydown.enter)="onEnter($event)"
              [disabled]="isLoading"
              rows="1">
            </textarea>
            <button class="send-btn" (click)="send()" [disabled]="!inputText.trim() || isLoading">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <line x1="22" y1="2" x2="11" y2="13"/>
                <polygon points="22 2 15 22 11 13 2 9 22 2"/>
              </svg>
            </button>
          </div>
          <div class="input-hint">Appuyez sur Entrée pour envoyer · Shift+Entrée pour un saut de ligne</div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .chat-page {
      display: grid; grid-template-columns: 280px 1fr;
      height: calc(100vh - 64px);
      background: var(--gray-light);
    }

    /* Sidebar */
    .chat-sidebar {
      background: var(--navy);
      padding: 1.5rem 1.2rem;
      display: flex; flex-direction: column; gap: 0;
      overflow-y: auto;
    }
    .sidebar-header {
      display: flex; align-items: center; gap: 0.8rem;
      padding-bottom: 1.5rem;
      border-bottom: 1px solid rgba(255,255,255,0.08);
      margin-bottom: 1.2rem;
    }
    .sidebar-icon {
      width: 42px; height: 42px; border-radius: 10px;
      background: var(--teal); display: flex; align-items: center;
      justify-content: center; font-size: 1.2rem; flex-shrink: 0;
    }
    .sidebar-title { color: #fff; font-weight: 700; font-size: 0.95rem; }
    .sidebar-sub { color: rgba(255,255,255,0.45); font-size: 0.7rem; margin-top: 2px; }

    .section-label {
      font-size: 0.62rem; color: rgba(255,255,255,0.35);
      text-transform: uppercase; letter-spacing: 2px;
      margin-bottom: 0.7rem;
    }
    .suggestions { display: flex; flex-direction: column; gap: 0.4rem; }
    .suggestion {
      text-align: left; padding: 0.65rem 0.9rem;
      background: rgba(255,255,255,0.05);
      border: 1px solid rgba(255,255,255,0.08);
      border-radius: 8px; color: rgba(255,255,255,0.7);
      font-size: 0.78rem; cursor: pointer; transition: all 0.2s;
      display: flex; align-items: flex-start; gap: 0.5rem; line-height: 1.4;
    }
    .suggestion-arrow { color: var(--teal); font-size: 1rem; flex-shrink: 0; }
    .suggestion:hover { background: rgba(42,191,191,0.12); border-color: var(--teal); color: #fff; }

    .capabilities { display: flex; flex-direction: column; gap: 0.6rem; }
    .capability { display: flex; align-items: center; gap: 0.6rem; font-size: 0.77rem; color: rgba(255,255,255,0.55); }
    .cap-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }

    .sidebar-footer { margin-top: auto; padding-top: 1.5rem; }
    .footer-badge {
      display: flex; align-items: center; gap: 0.5rem;
      padding: 0.6rem 0.9rem;
      background: rgba(255,255,255,0.05); border-radius: 8px;
      font-size: 0.72rem; color: rgba(255,255,255,0.4);
    }

    /* Chat main */
    .chat-main {
      display: flex; flex-direction: column;
      background: var(--gray-light);
      overflow: hidden;
    }

    .chat-header {
      display: flex; align-items: center; gap: 1rem;
      padding: 1rem 1.5rem;
      background: var(--white);
      border-bottom: 1px solid var(--border);
      box-shadow: 0 1px 8px rgba(30,42,120,0.06);
      flex-shrink: 0;
    }
    .chat-avatar {
      width: 44px; height: 44px; border-radius: 12px;
      background: var(--navy);
      display: flex; align-items: center; justify-content: center;
      color: var(--teal); flex-shrink: 0;
    }
    .chat-title { font-weight: 800; color: var(--navy); font-size: 0.95rem; }
    .chat-subtitle { font-size: 0.72rem; color: var(--gray); margin-top: 2px; }
    .header-status { margin-left: auto; }
    .status-pill {
      display: flex; align-items: center; gap: 0.4rem;
      padding: 0.3rem 0.8rem;
      background: rgba(46,204,113,0.1); border: 1px solid rgba(46,204,113,0.25);
      border-radius: 20px; font-size: 0.72rem; color: #2ecc71; font-weight: 700;
    }
    .status-dot {
      width: 6px; height: 6px; border-radius: 50%; background: #2ecc71;
      animation: pulse 2s infinite;
    }
    @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }

    /* Messages */
    .messages {
      flex: 1; overflow-y: auto;
      padding: 1.5rem; display: flex; flex-direction: column; gap: 1.2rem;
    }

    /* Welcome */
    .welcome {
      text-align: center; padding: 3rem 2rem;
      max-width: 520px; margin: auto;
    }
    .welcome-logo {
      font-size: 3rem; color: var(--navy); margin-bottom: 1rem;
    }
    .welcome h2 { font-family: 'Playfair Display', serif; color: var(--navy); margin-bottom: 0.8rem; font-size: 1.6rem; }
    .welcome p { color: var(--gray); font-size: 0.9rem; line-height: 1.7; margin-bottom: 1.5rem; }
    .welcome-chips { display: flex; flex-wrap: wrap; gap: 0.5rem; justify-content: center; }
    .chip {
      padding: 0.45rem 1rem;
      background: rgba(30,42,120,0.06); border: 1px solid rgba(30,42,120,0.12);
      border-radius: 20px; font-size: 0.78rem; color: var(--navy);
      cursor: pointer; transition: all 0.2s; font-weight: 600;
    }
    .chip:hover { background: var(--navy); color: #fff; }

    /* Messages */
    .message { display: flex; gap: 0.8rem; }
    .message.user { justify-content: flex-end; }
    .message.assistant { justify-content: flex-start; align-items: flex-start; }

    .msg-avatar {
      width: 34px; height: 34px; border-radius: 8px;
      background: var(--navy); color: var(--teal);
      display: flex; align-items: center; justify-content: center;
      font-size: 0.9rem; flex-shrink: 0; margin-top: 2px;
    }

    .msg-bubble {
      max-width: 520px; padding: 0.85rem 1.1rem;
      background: var(--navy); color: #fff;
      border-radius: 12px 12px 2px 12px;
      font-size: 0.88rem; line-height: 1.6; font-weight: 600;
    }

    .msg-content { max-width: 680px; display: flex; flex-direction: column; gap: 0.7rem; }

    .msg-text {
      background: var(--white); border: 1px solid var(--border);
      border-radius: 2px 12px 12px 12px;
      padding: 0.85rem 1.1rem; font-size: 0.88rem;
      color: var(--text-dark); line-height: 1.6;
      box-shadow: var(--shadow);
    }

    /* Loading */
    .msg-loading {
      display: flex; align-items: center; gap: 5px;
      padding: 0.8rem 1rem;
      background: var(--white); border-radius: 12px;
      border: 1px solid var(--border);
    }
    .msg-loading span {
      width: 8px; height: 8px; border-radius: 50%; background: var(--navy);
      animation: bounce 1.2s infinite;
    }
    .msg-loading span:nth-child(2) { animation-delay: 0.2s; }
    .msg-loading span:nth-child(3) { animation-delay: 0.4s; }
    .msg-loading small { color: var(--gray); font-size: 0.75rem; margin-left: 0.5rem; }
    @keyframes bounce { 0%,80%,100%{transform:translateY(0)} 40%{transform:translateY(-7px)} }

    .msg-error {
      padding: 0.8rem 1rem; border-radius: 8px;
      background: rgba(192,57,43,0.08); border: 1px solid rgba(192,57,43,0.2);
      color: var(--coral); font-size: 0.85rem;
    }

    /* SQL block */
    .msg-sql {
      background: #1a2340; border-radius: 10px; overflow: hidden;
      border: 1px solid rgba(42,191,191,0.2);
    }
    .sql-header {
      display: flex; align-items: center; justify-content: space-between;
      padding: 0.5rem 1rem;
      border-bottom: 1px solid rgba(255,255,255,0.06);
    }
    .sql-label { font-size: 0.62rem; color: rgba(255,255,255,0.35); letter-spacing: 2px; text-transform: uppercase; }
    .sql-badge {
      padding: 0.15rem 0.5rem; border-radius: 4px;
      background: rgba(42,191,191,0.15); color: var(--teal);
      font-size: 0.65rem; font-weight: 700;
    }
    .msg-sql pre {
      margin: 0; padding: 0.9rem 1rem;
      font-size: 0.8rem; color: #a8ff78;
      font-family: 'Courier New', monospace; white-space: pre-wrap;
      line-height: 1.6;
    }

    /* Table */
    .msg-table {
      background: var(--white); border: 1px solid var(--border);
      border-radius: 10px; overflow: hidden;
      box-shadow: var(--shadow);
    }
    .table-header {
      display: flex; justify-content: space-between; align-items: center;
      padding: 0.6rem 1rem;
      border-bottom: 1px solid var(--border);
      font-size: 0.72rem; font-weight: 700; color: var(--navy);
    }
    .table-count {
      background: var(--teal); color: #fff;
      padding: 0.15rem 0.6rem; border-radius: 10px; font-size: 0.65rem;
    }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 0.82rem; }
    th {
      padding: 0.6rem 1rem; background: rgba(30,42,120,0.04);
      color: var(--navy); font-weight: 700; text-align: left;
      font-size: 0.73rem; text-transform: uppercase; letter-spacing: 0.5px;
    }
    td { padding: 0.6rem 1rem; color: var(--text-body); border-top: 1px solid var(--border); }
    tr:hover td { background: rgba(42,191,191,0.04); }

    /* Recommendation */
    .msg-recommendation {
      background: rgba(42,191,191,0.06);
      border: 1px solid rgba(42,191,191,0.2);
      border-left: 3px solid var(--teal);
      border-radius: 8px; padding: 0.9rem 1.1rem;
    }
    .rec-header { font-size: 0.75rem; font-weight: 800; color: var(--teal); margin-bottom: 0.4rem; }
    .msg-recommendation p { font-size: 0.83rem; color: var(--text-body); line-height: 1.6; }

    /* Input */
    .chat-input-area {
      padding: 1rem 1.5rem 1.2rem;
      background: var(--white);
      border-top: 1px solid var(--border);
      flex-shrink: 0;
    }
    .input-wrapper { display: flex; gap: 0.7rem; align-items: flex-end; }
    textarea {
      flex: 1; background: var(--gray-light);
      border: 1.5px solid var(--border); border-radius: 10px;
      color: var(--text-dark); padding: 0.85rem 1.1rem;
      font-size: 0.88rem; resize: none; outline: none;
      font-family: 'Nunito', sans-serif; line-height: 1.5;
      transition: border-color 0.2s;
    }
    textarea:focus { border-color: var(--navy); background: #fff; }
    textarea::placeholder { color: var(--gray); }
    textarea:disabled { opacity: 0.5; }
    .send-btn {
      width: 46px; height: 46px; border-radius: 10px;
      background: var(--navy); border: none; cursor: pointer;
      display: flex; align-items: center; justify-content: center;
      transition: all 0.2s; flex-shrink: 0;
      box-shadow: 0 2px 8px rgba(30,42,120,0.3);
    }
    .send-btn svg { width: 18px; height: 18px; color: var(--teal); }
    .send-btn:hover:not(:disabled) { background: var(--teal); transform: scale(1.05); }
    .send-btn:hover:not(:disabled) svg { color: var(--navy); }
    .send-btn:disabled { opacity: 0.4; cursor: not-allowed; }
    .table-more {
      padding: 0.45rem 1rem;
      font-size: 0.72rem; color: var(--gray);
      border-top: 1px solid var(--border);
      background: rgba(30,42,120,0.02);
      text-align: center;
    }
    .input-hint { font-size: 0.7rem; color: var(--gray); margin-top: 0.5rem; text-align: center; }
  `]
})
export class ChatbotComponent implements AfterViewChecked {
  @ViewChild('messagesContainer') private msgContainer!: ElementRef;

  messages: Message[] = [];
  inputText = '';
  isLoading = false;

  suggestions = [
    'Quel est le CA total ?',
    'Quels sont les 5 produits les plus vendus ?',
    'Quel est le taux de marge moyen ?',
    'Combien de commandes par mois ?',
    'Quelle ville génère le plus de revenu ?',
    'Quel est le délai moyen de livraison ?'
  ];

  capabilities = [
    { label: 'Agrégations dynamiques (SUM, AVG…)', color: '#2ABFBF' },
    { label: 'Filtrage par période, produit, ville', color: '#E67E22' },
    { label: 'Détection de seuils KPI', color: '#C0392B' },
    { label: 'Analyse comparative N vs N-1', color: '#1E2A78' },
    { label: 'SQL généré automatiquement', color: '#2ecc71' }
  ];

  constructor(private api: ApiService) {}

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
        assistantMsg.text = res.interpretation || 'Voici les résultats.';
        assistantMsg.sql = res.sql;
        assistantMsg.data = res.data;
        assistantMsg.recommendation = res.recommendation;
        if (res.error) assistantMsg.error = res.error;
        this.isLoading = false;
      },
      error: () => {
        assistantMsg.loading = false;
        assistantMsg.error = 'Erreur de connexion au backend Flask. Vérifiez que le serveur est lancé.';
        this.isLoading = false;
      }
    });
  }

  getColumns(data: any[]): string[] {
    if (!data?.length) return [];
    return Object.keys(data[0]);
  }

  private scrollToBottom() {
    try { this.msgContainer.nativeElement.scrollTop = this.msgContainer.nativeElement.scrollHeight; } catch {}
  }
}