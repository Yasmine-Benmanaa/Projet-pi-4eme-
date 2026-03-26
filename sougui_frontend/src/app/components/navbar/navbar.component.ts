import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
 
@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="navbar">
      <div class="brand">
        <div class="brand-logo">
          <span style="font-size:1.1rem">◈</span>
        </div>
        <div class="brand-text">
          <span class="brand-name">Sougui<span class="brand-tn">.TN</span></span>
          <span class="brand-sub">BI Platform</span>
        </div>
      </div>
 
      <div class="nav-links">
        <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{exact:true}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/>
            <rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>
          </svg>
          Dashboard
        </a>
        <a routerLink="/prediction" routerLinkActive="active">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
          </svg>
          Prédictions ML
        </a>
        <a routerLink="/intelligence" routerLinkActive="active" class="nav-new">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
          </svg>
          Intelligence IA
          <span class="nav-badge-new">NEW</span>
        </a>
        <a routerLink="/chat" routerLinkActive="active">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
          </svg>
          Assistant IA
        </a>
      </div>
 
      <div class="nav-right">
        <div class="nav-status">
          <span class="status-dot"></span>
          <span>Connecté</span>
        </div>
        <div class="nav-badge">BI 2025–2026</div>
      </div>
    </nav>
  `,
  styles: [`
    .navbar {
      position: fixed; top: 0; left: 0; right: 0; z-index: 100;
      height: 64px; background: var(--navy);
      display: flex; align-items: center;
      padding: 0 2rem; gap: 2rem;
      box-shadow: 0 2px 16px rgba(30,42,120,0.25);
    }
    .brand { display: flex; align-items: center; gap: 0.75rem; margin-right: auto; }
    .brand-logo {
      width: 38px; height: 38px; border-radius: 8px;
      background: var(--teal); display: flex; align-items: center;
      justify-content: center; color: var(--navy); font-weight: 900;
    }
    .brand-text { display: flex; flex-direction: column; }
    .brand-name { font-size: 1.15rem; color: #fff; font-weight: 800; line-height: 1.1; }
    .brand-tn { color: var(--teal); }
    .brand-sub { font-size: 0.62rem; color: rgba(255,255,255,0.45); text-transform: uppercase; letter-spacing: 2px; }
 
    .nav-links { display: flex; gap: 0.4rem; }
    .nav-links a {
      display: flex; align-items: center; gap: 0.5rem;
      padding: 0.5rem 1.1rem; color: rgba(255,255,255,0.65);
      text-decoration: none; font-size: 0.85rem; font-weight: 600;
      border-radius: 8px; transition: all 0.2s; border: 1px solid transparent;
      position: relative;
    }
    .nav-links a svg { width: 16px; height: 16px; }
    .nav-links a:hover { color: #fff; background: rgba(255,255,255,0.08); }
    .nav-links a.active { color: var(--navy); background: var(--teal); border-color: var(--teal); }
    .nav-links a.active .nav-badge-new { background: var(--navy); color: var(--teal); }
 
    /* NEW badge sur le lien Intelligence IA */
    .nav-badge-new {
      padding: 0.1rem 0.45rem; border-radius: 6px;
      background: var(--teal); color: var(--navy);
      font-size: 0.58rem; font-weight: 900; letter-spacing: 0.5px;
      margin-left: 2px; vertical-align: middle;
    }
 
    .nav-right { display: flex; align-items: center; gap: 1rem; }
    .nav-status { display: flex; align-items: center; gap: 0.4rem; font-size: 0.75rem; color: #2ecc71; }
    .status-dot {
      width: 7px; height: 7px; border-radius: 50%; background: #2ecc71;
      box-shadow: 0 0 8px #2ecc71; animation: pulse 2s infinite;
    }
    @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
    .nav-badge {
      padding: 0.25rem 0.75rem;
      background: rgba(42,191,191,0.15); border: 1px solid var(--teal);
      border-radius: 20px; font-size: 0.7rem; color: var(--teal); font-weight: 700;
    }
  `]
})
export class NavbarComponent {}