import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../services/api.service';

type Tab = 'image' | 'tendances' | 'suggestions';

@Component({
  selector: 'app-intelligence',
  standalone: true,
  imports: [CommonModule],
  template: `
  <div class="ia-page">

    <!-- Header -->
    <div class="page-header">
      <div class="header-left">
        <div class="header-icon">✦</div>
        <div>
          <h1>Intelligence IA</h1>
          <p>Analyse d'image · Tendances marché · Suggestions produits</p>
        </div>
      </div>
      <div class="powered-badge">
        <span class="badge-dot"></span>
        Propulsé par Ollama · LLaVA
      </div>
    </div>

    <!-- Tabs -->
    <div class="tabs">
      <button class="tab" [class.active]="activeTab==='image'" (click)="setTab('image')">
        <span class="tab-icon">📸</span>
        Analyse Image
      </button>
      <button class="tab" [class.active]="activeTab==='tendances'" (click)="setTab('tendances'); loadTendances()">
        <span class="tab-icon">🌍</span>
        Tendances Marché
      </button>
      <button class="tab" [class.active]="activeTab==='suggestions'" (click)="setTab('suggestions'); loadSuggestions()">
        <span class="tab-icon">💡</span>
        Nouvelles Idées
      </button>
    </div>

    <!-- ───────────── TAB: ANALYSE IMAGE ───────────── -->
    <div class="tab-content" *ngIf="activeTab==='image'">

      <!-- Upload zone -->
      <div class="upload-section">
        <div class="upload-card"
             [class.has-image]="previewUrl"
             [class.dragging]="isDragging"
             (dragover)="onDragOver($event)"
             (dragleave)="isDragging=false"
             (drop)="onDrop($event)"
             (click)="fileInput.click()">
          <input #fileInput type="file" accept="image/*" style="display:none"
                 (change)="onFileSelected($event)">

          <div *ngIf="!previewUrl" class="upload-placeholder">
            <div class="upload-icon">📷</div>
            <div class="upload-title">Déposez ou cliquez pour uploader</div>
            <div class="upload-sub">JPG, PNG, WEBP · Max 10 MB</div>
            <div class="upload-hint">Photo d'un produit artisanal à analyser</div>
          </div>

          <div *ngIf="previewUrl" class="upload-preview">
            <img [src]="previewUrl" alt="Produit">
            <div class="preview-overlay">
              <span>Changer l'image</span>
            </div>
          </div>
        </div>

        <button class="analyse-btn"
                [disabled]="!selectedFile || imageLoading"
                (click)="analyseImage()">
          <span *ngIf="!imageLoading">✦ Analyser avec LLaVA</span>
          <span *ngIf="imageLoading" class="loading-text">
            <span class="spinner"></span> Analyse en cours...
          </span>
        </button>
      </div>

      <!-- Error -->
      <div class="error-banner" *ngIf="imageError">⚠️ {{ imageError }}</div>

      <!-- Results -->
      <div class="image-results" *ngIf="imageResult && !imageLoading">

        <!-- Score card -->
        <div class="score-card">
          <div class="score-left">
            <div class="score-label">Score de potentiel</div>
            <div class="score-value" [style.color]="getScoreColor(imageResult.score_potentiel)">
              {{ imageResult.score_potentiel }}<span class="score-unit">/100</span>
            </div>
            <div class="score-bar">
              <div class="score-fill"
                   [style.width.%]="imageResult.score_potentiel"
                   [style.background]="getScoreColor(imageResult.score_potentiel)">
              </div>
            </div>
          </div>
          <div class="score-right">
            <div class="score-detail">
              <div class="detail-row">
                <span class="detail-label">Nom suggéré</span>
                <span class="detail-value">{{ imageResult.nom_suggere }}</span>
              </div>
              <div class="detail-row">
                <span class="detail-label">Catégorie</span>
                <span class="detail-value">{{ imageResult.categorie_suggeree }}</span>
              </div>
              <div class="detail-row">
                <span class="detail-label">Prix recommandé</span>
                <span class="detail-value highlight">{{ imageResult.prediction_ventes?.prix_recommande }} TND</span>
              </div>
              <div class="detail-row">
                <span class="detail-label">Ventes estimées</span>
                <span class="detail-value">~{{ imageResult.prediction_ventes?.estimation_mensuelle }}/mois</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Prediction badge -->
        <div class="prediction-banner" [class]="'level-' + imageResult.prediction_ventes?.niveau">
          <div class="pred-icon">{{ getPredIcon(imageResult.prediction_ventes?.niveau) }}</div>
          <div>
            <div class="pred-level">Potentiel de vente : <strong>{{ imageResult.prediction_ventes?.niveau | titlecase }}</strong></div>
            <div class="pred-justify">{{ imageResult.prediction_ventes?.justification }}</div>
          </div>
        </div>

        <!-- Points forts / à améliorer -->
        <div class="two-col">
          <div class="analysis-card green">
            <div class="ac-title">✅ Points forts</div>
            <ul>
              <li *ngFor="let p of imageResult.analyse?.points_forts">{{ p }}</li>
            </ul>
          </div>
          <div class="analysis-card orange">
            <div class="ac-title">🔧 À améliorer</div>
            <ul>
              <li *ngFor="let p of imageResult.analyse?.points_amelioration">{{ p }}</li>
            </ul>
          </div>
        </div>

        <!-- Recommandations -->
        <div class="reco-card">
          <div class="reco-title">💡 Recommandations</div>
          <div class="reco-list">
            <div class="reco-item" *ngFor="let r of imageResult.recommandations; let i = index">
              <div class="reco-num">{{ i+1 }}</div>
              <div>{{ r }}</div>
            </div>
          </div>
        </div>

        <!-- Tendance marché -->
        <div class="trend-note">
          <span class="trend-icon">🌍</span>
          <span>{{ imageResult.tendance_marche }}</span>
        </div>

      </div>
    </div>

    <!-- ───────────── TAB: TENDANCES ───────────── -->
    <div class="tab-content" *ngIf="activeTab==='tendances'">

      <div class="section-intro">
        <div class="intro-icon">🌍</div>
        <div>
          <div class="intro-title">Tendances marché en temps réel</div>
          <div class="intro-sub">Ollama analyse le marché tunisien et compare avec ton catalogue</div>
        </div>
        <button class="refresh-btn" (click)="loadTendances()" [disabled]="tendancesLoading">
          <span *ngIf="!tendancesLoading">🔄 Actualiser</span>
          <span *ngIf="tendancesLoading"><span class="spinner"></span> Recherche...</span>
        </button>
      </div>

      <div class="loading-state" *ngIf="tendancesLoading">
        <div class="loading-dots"><span></span><span></span><span></span></div>
        <div class="loading-msg">Claude recherche les tendances du marché tunisien...</div>
      </div>

      <div class="error-banner" *ngIf="tendancesError">⚠️ {{ tendancesError }}</div>

      <div *ngIf="tendancesResult && !tendancesLoading">

        <!-- Catégories en hausse/baisse -->
        <div class="two-col">
          <div class="analysis-card green">
            <div class="ac-title">📈 Catégories en hausse</div>
            <div class="tag-list">
              <span class="tag up" *ngFor="let c of tendancesResult.categories_en_hausse">{{ c }}</span>
            </div>
          </div>
          <div class="analysis-card orange">
            <div class="ac-title">📉 Catégories en baisse</div>
            <div class="tag-list">
              <span class="tag down" *ngFor="let c of tendancesResult.categories_en_baisse">{{ c }}</span>
            </div>
          </div>
        </div>

        <!-- Tendances globales -->
        <div class="section-title">🔥 Tendances globales</div>
        <div class="tendances-grid">
          <div class="tendance-card" *ngFor="let t of tendancesResult.tendances_globales">
            <div class="tendance-header">
              <div class="tendance-name">{{ t.tendance }}</div>
              <div class="tendance-score">
                <div class="score-mini-bar">
                  <div class="score-mini-fill" [style.width.%]="t.score_opportunite * 10"></div>
                </div>
                <span>{{ t.score_opportunite }}/10</span>
              </div>
            </div>
            <div class="tendance-desc">{{ t.description }}</div>
            <div class="tendance-opp">
              <span class="opp-label">💡</span>{{ t.opportunite }}
            </div>
          </div>
        </div>

        <!-- Événements à venir -->
        <div class="section-title">📅 Événements & saisonnalité</div>
        <div class="events-list">
          <div class="event-card" *ngFor="let e of tendancesResult.evenements_a_venir">
            <div class="event-date">{{ e.date_approx }}</div>
            <div class="event-body">
              <div class="event-name">{{ e.evenement }}</div>
              <div class="event-products">
                <span *ngFor="let p of e.produits_recommandes" class="event-tag">{{ p }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Analyse vs catalogue -->
        <div class="insight-box">
          <div class="insight-icon">📊</div>
          <div>
            <div class="insight-title">Analyse vs ton catalogue</div>
            <div class="insight-text">{{ tendancesResult.analyse_vs_catalogue }}</div>
          </div>
        </div>

        <!-- Actions immédiates -->
        <div class="reco-card">
          <div class="reco-title">⚡ Actions immédiates</div>
          <div class="reco-list">
            <div class="reco-item" *ngFor="let a of tendancesResult.actions_immediates; let i = index">
              <div class="reco-num">{{ i+1 }}</div>
              <div>{{ a }}</div>
            </div>
          </div>
        </div>

      </div>
    </div>

    <!-- ───────────── TAB: SUGGESTIONS ───────────── -->
    <div class="tab-content" *ngIf="activeTab==='suggestions'">

      <div class="section-intro">
        <div class="intro-icon">💡</div>
        <div>
          <div class="intro-title">Nouveaux produits à lancer</div>
          <div class="intro-sub">Basé sur les gaps de ton catalogue et les tendances marché</div>
        </div>
        <button class="refresh-btn" (click)="loadSuggestions()" [disabled]="suggestionsLoading">
          <span *ngIf="!suggestionsLoading">🔄 Regénérer</span>
          <span *ngIf="suggestionsLoading"><span class="spinner"></span> Analyse...</span>
        </button>
      </div>

      <div class="loading-state" *ngIf="suggestionsLoading">
        <div class="loading-dots"><span></span><span></span><span></span></div>
        <div class="loading-msg">Claude analyse ton catalogue et identifie les opportunités...</div>
      </div>

      <div class="error-banner" *ngIf="suggestionsError">⚠️ {{ suggestionsError }}</div>

      <div *ngIf="suggestionsResult && !suggestionsLoading">

        <!-- Résumé stratégique -->
        <div class="insight-box">
          <div class="insight-icon">🎯</div>
          <div>
            <div class="insight-title">Résumé stratégique</div>
            <div class="insight-text">{{ suggestionsResult.resume_strategique }}</div>
          </div>
        </div>

        <!-- Gap + Priorité -->
        <div class="two-col">
          <div class="stat-mini-card teal">
            <div class="smc-label">Catégorie prioritaire</div>
            <div class="smc-value">{{ suggestionsResult.categorie_prioritaire }}</div>
          </div>
          <div class="stat-mini-card coral">
            <div class="smc-label">Gap identifié</div>
            <div class="smc-value">{{ suggestionsResult.gap_identifie }}</div>
          </div>
        </div>

        <!-- Suggestions cards -->
        <div class="section-title">🚀 Top 5 produits à lancer</div>
        <div class="suggestions-list">
          <div class="suggestion-card" *ngFor="let s of suggestionsResult.suggestions">
            <div class="sug-rank">{{ s.rang }}</div>
            <div class="sug-body">
              <div class="sug-header">
                <div class="sug-name">{{ s.nom_produit }}</div>
                <div class="sug-meta">
                  <span class="sug-cat">{{ s.categorie }}</span>
                  <span class="sug-effort" [class]="'effort-'+s.effort_lancement">
                    {{ s.effort_lancement }}
                  </span>
                  <span class="sug-season">{{ s.saisonnalite }}</span>
                </div>
              </div>
              <div class="sug-desc">{{ s.description }}</div>
              <div class="sug-why">{{ s.pourquoi }}</div>
              <div class="sug-footer">
                <div class="sug-price">{{ s.prix_cible }} TND</div>
                <div class="sug-score-wrap">
                  <span class="sug-score-label">Potentiel</span>
                  <div class="score-mini-bar wide">
                    <div class="score-mini-fill" [style.width.%]="s.score_potentiel"
                         [style.background]="getScoreColor(s.score_potentiel)"></div>
                  </div>
                  <span [style.color]="getScoreColor(s.score_potentiel)">{{ s.score_potentiel }}/100</span>
                </div>
                <div class="sug-target">👤 {{ s.public_cible }}</div>
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>

  </div>
  `,
  styles: [`
    .ia-page {
      padding: 2rem;
      max-width: 1100px;
      margin: 0 auto;
    }

    /* Header */
    .page-header {
      display: flex; align-items: center; justify-content: space-between;
      margin-bottom: 2rem;
    }
    .header-left { display: flex; align-items: center; gap: 1rem; }
    .header-icon {
      width: 52px; height: 52px; border-radius: 14px;
      background: var(--navy); color: var(--teal);
      display: flex; align-items: center; justify-content: center;
      font-size: 1.4rem; flex-shrink: 0;
    }
    .page-header h1 { font-size: 1.5rem; color: var(--navy); font-weight: 800; margin: 0; }
    .page-header p  { font-size: 0.8rem; color: var(--gray); margin: 2px 0 0; }
    .powered-badge {
      display: flex; align-items: center; gap: 0.5rem;
      padding: 0.4rem 1rem; border-radius: 20px;
      background: rgba(42,191,191,0.1); border: 1px solid rgba(42,191,191,0.3);
      font-size: 0.75rem; font-weight: 700; color: var(--teal);
    }
    .badge-dot {
      width: 7px; height: 7px; border-radius: 50%; background: var(--teal);
      animation: pulse 2s infinite;
    }
    @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.4} }

    /* Tabs */
    .tabs {
      display: flex; gap: 0.5rem; margin-bottom: 1.5rem;
      border-bottom: 2px solid var(--border); padding-bottom: 0;
    }
    .tab {
      display: flex; align-items: center; gap: 0.5rem;
      padding: 0.65rem 1.2rem;
      background: none; border: none; cursor: pointer;
      font-size: 0.87rem; font-weight: 700; color: var(--gray);
      border-bottom: 2px solid transparent; margin-bottom: -2px;
      transition: all 0.2s; font-family: 'Nunito', sans-serif;
      border-radius: 8px 8px 0 0;
    }
    .tab:hover { color: var(--navy); background: rgba(30,42,120,0.04); }
    .tab.active { color: var(--navy); border-bottom-color: var(--teal); }
    .tab-icon { font-size: 1rem; }

    .tab-content { animation: fadeUp 0.3s ease; }
    @keyframes fadeUp { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:translateY(0)} }

    /* Upload */
    .upload-section { display: flex; flex-direction: column; align-items: center; gap: 1rem; margin-bottom: 2rem; }
    .upload-card {
      width: 100%; max-width: 480px; height: 240px;
      border: 2px dashed var(--border); border-radius: 16px;
      display: flex; align-items: center; justify-content: center;
      cursor: pointer; transition: all 0.2s; position: relative; overflow: hidden;
      background: #fff;
    }
    .upload-card:hover, .upload-card.dragging {
      border-color: var(--teal); background: rgba(42,191,191,0.04);
    }
    .upload-card.has-image { border-style: solid; border-color: var(--teal); }
    .upload-placeholder { text-align: center; padding: 2rem; }
    .upload-icon { font-size: 2.5rem; margin-bottom: 0.75rem; }
    .upload-title { font-weight: 700; color: var(--navy); margin-bottom: 0.3rem; }
    .upload-sub { font-size: 0.78rem; color: var(--gray); margin-bottom: 0.4rem; }
    .upload-hint { font-size: 0.75rem; color: var(--teal); font-weight: 600; }
    .upload-preview { width: 100%; height: 100%; }
    .upload-preview img { width: 100%; height: 100%; object-fit: contain; }
    .preview-overlay {
      position: absolute; inset: 0; background: rgba(30,42,120,0.55);
      display: flex; align-items: center; justify-content: center;
      color: #fff; font-weight: 700; opacity: 0; transition: opacity 0.2s;
    }
    .upload-card:hover .preview-overlay { opacity: 1; }

    .analyse-btn {
      padding: 0.8rem 2.5rem; border-radius: 12px;
      background: var(--navy); color: #fff; border: none;
      font-size: 0.95rem; font-weight: 800; cursor: pointer;
      font-family: 'Nunito', sans-serif; transition: all 0.2s;
      box-shadow: 0 4px 16px rgba(30,42,120,0.25);
    }
    .analyse-btn:hover:not(:disabled) { background: var(--teal); color: var(--navy); transform: translateY(-1px); }
    .analyse-btn:disabled { opacity: 0.5; cursor: not-allowed; }

    /* Loading */
    .loading-state { text-align: center; padding: 3rem; }
    .loading-dots { display: flex; gap: 6px; justify-content: center; margin-bottom: 1rem; }
    .loading-dots span {
      width: 10px; height: 10px; border-radius: 50%;
      background: var(--navy); animation: bounce 1.2s infinite;
    }
    .loading-dots span:nth-child(2) { animation-delay: .2s; }
    .loading-dots span:nth-child(3) { animation-delay: .4s; }
    @keyframes bounce { 0%,80%,100%{transform:translateY(0)} 40%{transform:translateY(-8px)} }
    .loading-msg { color: var(--gray); font-size: 0.88rem; }

    .spinner {
      display: inline-block; width: 14px; height: 14px;
      border: 2px solid rgba(255,255,255,0.3); border-top-color: #fff;
      border-radius: 50%; animation: spin .7s linear infinite; margin-right: 6px;
    }
    @keyframes spin { to{transform:rotate(360deg)} }
    .loading-text { display: flex; align-items: center; }

    .error-banner {
      padding: 0.9rem 1.2rem; border-radius: 10px; margin-bottom: 1.5rem;
      background: rgba(192,57,43,0.08); border: 1px solid rgba(192,57,43,0.2);
      color: var(--coral); font-size: 0.85rem;
    }

    /* Score card */
    .score-card {
      display: flex; gap: 1.5rem; background: #fff;
      border: 1px solid var(--border); border-radius: 16px;
      padding: 1.5rem; margin-bottom: 1rem;
      box-shadow: var(--shadow);
    }
    .score-left { flex-shrink: 0; text-align: center; }
    .score-label { font-size: 0.72rem; color: var(--gray); text-transform: uppercase; letter-spacing: 1px; font-weight: 700; }
    .score-value { font-size: 3.5rem; font-weight: 800; line-height: 1; margin: 0.3rem 0; }
    .score-unit { font-size: 1rem; color: var(--gray); }
    .score-bar { width: 80px; height: 6px; background: var(--border); border-radius: 3px; margin: 0.5rem auto 0; overflow: hidden; }
    .score-fill { height: 100%; border-radius: 3px; transition: width 1s ease; }
    .score-right { flex: 1; }
    .score-detail { display: flex; flex-direction: column; gap: 0.6rem; }
    .detail-row { display: flex; justify-content: space-between; align-items: center; padding: 0.4rem 0; border-bottom: 1px solid var(--border); }
    .detail-row:last-child { border-bottom: none; }
    .detail-label { font-size: 0.78rem; color: var(--gray); font-weight: 600; }
    .detail-value { font-size: 0.85rem; color: var(--navy); font-weight: 700; }
    .detail-value.highlight { color: var(--teal); }

    /* Prediction banner */
    .prediction-banner {
      display: flex; gap: 1rem; align-items: flex-start;
      padding: 1rem 1.2rem; border-radius: 12px; margin-bottom: 1rem;
      border-left: 4px solid;
    }
    .level-faible    { background: rgba(192,57,43,.07);  border-color: var(--coral);        }
    .level-moyen     { background: rgba(230,126,34,.07); border-color: var(--orange);       }
    .level-élevé     { background: rgba(42,191,191,.07); border-color: var(--teal);         }
    .level-très\ élevé { background: rgba(30,42,120,.07); border-color: var(--navy);        }
    .pred-icon { font-size: 1.8rem; flex-shrink: 0; }
    .pred-level { font-weight: 700; color: var(--navy); margin-bottom: 0.2rem; }
    .pred-justify { font-size: 0.82rem; color: var(--gray); }

    /* Two col */
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 1rem; }
    .analysis-card {
      background: #fff; border-radius: 12px; padding: 1.2rem;
      border: 1px solid var(--border); box-shadow: var(--shadow);
    }
    .analysis-card.green { border-left: 3px solid #2ecc71; }
    .analysis-card.orange { border-left: 3px solid var(--orange); }
    .ac-title { font-weight: 800; color: var(--navy); margin-bottom: 0.8rem; font-size: 0.88rem; }
    .analysis-card ul { padding-left: 1.2rem; }
    .analysis-card li { font-size: 0.83rem; color: var(--text-body); margin-bottom: 0.4rem; line-height: 1.5; }

    /* Tags */
    .tag-list { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 0.5rem; }
    .tag { padding: 0.25rem 0.75rem; border-radius: 20px; font-size: 0.75rem; font-weight: 700; }
    .tag.up   { background: rgba(46,204,113,.12); color: #1e8449; }
    .tag.down { background: rgba(192,57,43,.1);   color: var(--coral); }

    /* Reco card */
    .reco-card {
      background: rgba(42,191,191,0.05); border: 1px solid rgba(42,191,191,0.2);
      border-radius: 12px; padding: 1.2rem; margin-bottom: 1rem;
    }
    .reco-title { font-weight: 800; color: var(--navy); margin-bottom: 1rem; font-size: 0.9rem; }
    .reco-list { display: flex; flex-direction: column; gap: 0.6rem; }
    .reco-item { display: flex; gap: 0.8rem; align-items: flex-start; }
    .reco-num {
      min-width: 24px; height: 24px; border-radius: 50%;
      background: var(--navy); color: var(--teal);
      display: flex; align-items: center; justify-content: center;
      font-size: 0.7rem; font-weight: 800; flex-shrink: 0; margin-top: 1px;
    }
    .reco-item > div:last-child { font-size: 0.83rem; color: var(--text-body); line-height: 1.5; }

    /* Trend note */
    .trend-note {
      display: flex; gap: 0.75rem; align-items: flex-start;
      padding: 0.9rem 1.2rem; border-radius: 10px;
      background: rgba(30,42,120,0.04); border: 1px solid var(--border);
      font-size: 0.83rem; color: var(--text-body); line-height: 1.5;
    }
    .trend-icon { font-size: 1.1rem; flex-shrink: 0; margin-top: 1px; }

    /* Section intro */
    .section-intro {
      display: flex; align-items: center; gap: 1rem;
      background: #fff; padding: 1rem 1.5rem; border-radius: 12px;
      border: 1px solid var(--border); margin-bottom: 1.5rem;
      box-shadow: var(--shadow);
    }
    .intro-icon { font-size: 1.8rem; }
    .intro-title { font-weight: 800; color: var(--navy); font-size: 0.95rem; }
    .intro-sub { font-size: 0.78rem; color: var(--gray); margin-top: 2px; }
    .refresh-btn {
      margin-left: auto; padding: 0.55rem 1.2rem; border-radius: 10px;
      background: var(--navy); color: var(--teal); border: none;
      font-size: 0.82rem; font-weight: 700; cursor: pointer;
      font-family: 'Nunito', sans-serif; display: flex; align-items: center; gap: 0.4rem;
      transition: all 0.2s;
    }
    .refresh-btn:hover:not(:disabled) { background: var(--teal); color: var(--navy); }
    .refresh-btn:disabled { opacity: 0.5; cursor: not-allowed; }

    /* Section title */
    .section-title {
      font-weight: 800; color: var(--navy); font-size: 0.9rem;
      margin: 1.5rem 0 0.8rem; letter-spacing: 0.3px;
    }

    /* Tendances grid */
    .tendances-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1rem; margin-bottom: 1rem; }
    .tendance-card {
      background: #fff; border-radius: 12px; padding: 1.2rem;
      border: 1px solid var(--border); box-shadow: var(--shadow);
    }
    .tendance-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.6rem; }
    .tendance-name { font-weight: 800; color: var(--navy); font-size: 0.88rem; }
    .tendance-score { display: flex; align-items: center; gap: 0.4rem; font-size: 0.75rem; color: var(--gray); }
    .score-mini-bar { width: 48px; height: 4px; background: var(--border); border-radius: 2px; overflow: hidden; }
    .score-mini-fill { height: 100%; background: var(--teal); border-radius: 2px; }
    .score-mini-bar.wide { width: 80px; }
    .tendance-desc { font-size: 0.8rem; color: var(--text-body); margin-bottom: 0.6rem; line-height: 1.4; }
    .tendance-opp { font-size: 0.78rem; color: var(--gray); display: flex; gap: 0.3rem; }
    .opp-label { flex-shrink: 0; }

    /* Events */
    .events-list { display: flex; flex-direction: column; gap: 0.6rem; margin-bottom: 1rem; }
    .event-card {
      display: flex; gap: 1rem; align-items: flex-start;
      background: #fff; padding: 0.9rem 1.2rem; border-radius: 10px;
      border: 1px solid var(--border);
    }
    .event-date {
      min-width: 64px; text-align: center; padding: 0.3rem 0.6rem;
      background: var(--navy); color: var(--teal); border-radius: 8px;
      font-size: 0.72rem; font-weight: 800; flex-shrink: 0;
    }
    .event-name { font-weight: 700; color: var(--navy); font-size: 0.87rem; margin-bottom: 0.3rem; }
    .event-products { display: flex; flex-wrap: wrap; gap: 0.3rem; }
    .event-tag { padding: 0.15rem 0.6rem; background: rgba(42,191,191,.1); color: var(--teal); border-radius: 10px; font-size: 0.72rem; font-weight: 700; }

    /* Insight box */
    .insight-box {
      display: flex; gap: 1rem; background: rgba(30,42,120,.04);
      border: 1px solid var(--border); border-left: 4px solid var(--navy);
      border-radius: 10px; padding: 1rem 1.2rem; margin-bottom: 1rem;
    }
    .insight-icon { font-size: 1.5rem; flex-shrink: 0; }
    .insight-title { font-weight: 800; color: var(--navy); font-size: 0.87rem; margin-bottom: 0.3rem; }
    .insight-text { font-size: 0.83rem; color: var(--text-body); line-height: 1.5; }

    /* Mini stat cards */
    .stat-mini-card {
      background: #fff; border-radius: 12px; padding: 1.2rem;
      border: 1px solid var(--border); box-shadow: var(--shadow);
    }
    .stat-mini-card.teal  { border-left: 4px solid var(--teal); }
    .stat-mini-card.coral { border-left: 4px solid var(--coral); }
    .smc-label { font-size: 0.72rem; color: var(--gray); text-transform: uppercase; letter-spacing: 1px; font-weight: 700; margin-bottom: 0.4rem; }
    .smc-value { font-size: 0.9rem; color: var(--navy); font-weight: 800; line-height: 1.4; }

    /* Suggestions */
    .suggestions-list { display: flex; flex-direction: column; gap: 1rem; }
    .suggestion-card {
      display: flex; gap: 1.2rem;
      background: #fff; border-radius: 14px; padding: 1.3rem;
      border: 1px solid var(--border); box-shadow: var(--shadow);
      transition: box-shadow 0.2s;
    }
    .suggestion-card:hover { box-shadow: var(--shadow-lg); }
    .sug-rank {
      width: 36px; height: 36px; border-radius: 10px;
      background: var(--navy); color: var(--teal);
      display: flex; align-items: center; justify-content: center;
      font-size: 1.1rem; font-weight: 900; flex-shrink: 0;
    }
    .sug-body { flex: 1; }
    .sug-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 0.5rem; flex-wrap: wrap; gap: 0.4rem; }
    .sug-name { font-size: 1rem; font-weight: 800; color: var(--navy); }
    .sug-meta { display: flex; gap: 0.4rem; flex-wrap: wrap; }
    .sug-cat  { padding: 0.15rem 0.6rem; background: rgba(30,42,120,.08); color: var(--navy); border-radius: 6px; font-size: 0.72rem; font-weight: 700; }
    .effort-faible  { padding: 0.15rem 0.6rem; background: rgba(46,204,113,.1);  color: #1e8449;     border-radius: 6px; font-size: 0.72rem; font-weight: 700; }
    .effort-moyen   { padding: 0.15rem 0.6rem; background: rgba(230,126,34,.1);  color: var(--orange); border-radius: 6px; font-size: 0.72rem; font-weight: 700; }
    .effort-élevé   { padding: 0.15rem 0.6rem; background: rgba(192,57,43,.1);   color: var(--coral);  border-radius: 6px; font-size: 0.72rem; font-weight: 700; }
    .sug-season { padding: 0.15rem 0.6rem; background: rgba(42,191,191,.1); color: var(--teal); border-radius: 6px; font-size: 0.72rem; font-weight: 700; }
    .sug-desc { font-size: 0.87rem; color: var(--navy); font-weight: 600; margin-bottom: 0.3rem; }
    .sug-why  { font-size: 0.8rem; color: var(--gray); line-height: 1.5; margin-bottom: 0.8rem; }
    .sug-footer { display: flex; align-items: center; gap: 1.5rem; flex-wrap: wrap; }
    .sug-price { font-size: 1.1rem; font-weight: 800; color: var(--teal); }
    .sug-score-wrap { display: flex; align-items: center; gap: 0.5rem; font-size: 0.78rem; color: var(--gray); }
    .sug-score-label { font-weight: 700; }
    .sug-target { font-size: 0.77rem; color: var(--gray); }
  `]
})
export class IntelligenceComponent implements OnInit {

  activeTab: Tab = 'image';

  // Image tab
  selectedFile: File | null = null;
  previewUrl: string | null = null;
  isDragging = false;
  imageLoading = false;
  imageResult: any = null;
  imageError: string | null = null;

  // Tendances tab
  tendancesLoading = false;
  tendancesResult: any = null;
  tendancesError: string | null = null;

  // Suggestions tab
  suggestionsLoading = false;
  suggestionsResult: any = null;
  suggestionsError: string | null = null;

  constructor(private api: ApiService) {}

  ngOnInit() {}

  setTab(tab: Tab) { this.activeTab = tab; }

  // ── Image ──────────────────────────────────────────────────────────────────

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
    reader.onload = (e) => { this.previewUrl = e.target?.result as string; };
    reader.readAsDataURL(file);
  }

  analyseImage() {
    if (!this.selectedFile) return;
    this.imageLoading = true;
    this.imageError   = null;
    this.imageResult  = null;

    this.api.analyseImage(this.selectedFile).subscribe({
      next: (res) => { this.imageResult = res; this.imageLoading = false; },
      error: (err) => {
        this.imageError   = err.error?.error || 'Erreur lors de l\'analyse. Vérifiez qu\'Ollama est lancé avec le modèle llava (ollama serve).';
        this.imageLoading = false;
      }
    });
  }

  // ── Tendances ──────────────────────────────────────────────────────────────

  loadTendances() {
    if (this.tendancesLoading) return;
    this.tendancesLoading = true;
    this.tendancesError   = null;

    this.api.getTendances().subscribe({
      next: (res) => { this.tendancesResult = res; this.tendancesLoading = false; },
      error: (err) => {
        this.tendancesError   = err.error?.error || 'Erreur lors de la recherche des tendances.';
        this.tendancesLoading = false;
      }
    });
  }

  // ── Suggestions ────────────────────────────────────────────────────────────

  loadSuggestions() {
    if (this.suggestionsLoading) return;
    this.suggestionsLoading = true;
    this.suggestionsError   = null;

    this.api.getSuggestions().subscribe({
      next: (res) => { this.suggestionsResult = res; this.suggestionsLoading = false; },
      error: (err) => {
        this.suggestionsError   = err.error?.error || 'Erreur lors de la génération des suggestions.';
        this.suggestionsLoading = false;
      }
    });
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  getScoreColor(score: number): string {
    if (score >= 75) return '#2ABFBF';
    if (score >= 50) return '#E67E22';
    return '#C0392B';
  }

  getPredIcon(niveau: string): string {
    const map: any = { 'faible': '📉', 'moyen': '📊', 'élevé': '📈', 'très élevé': '🚀' };
    return map[niveau] || '📊';
  }
}