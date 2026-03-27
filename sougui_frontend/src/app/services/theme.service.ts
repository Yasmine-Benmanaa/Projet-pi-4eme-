import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export type Lang = 'fr' | 'en';

const TRANSLATIONS: Record<Lang, Record<string, string>> = {
  fr: {
    // Navbar
    'nav.dashboard':    'Dashboard',
    'nav.prediction':   'Prédictions ML',
    'nav.intelligence': 'Intelligence IA',
    'nav.chat':         'Assistant IA',
    'nav.connected':    'Connecté',
    'nav.theme.dark':   'Mode sombre',
    'nav.theme.light':  'Mode clair',

    // Dashboard
    'dash.title':       'Tableau de Bord',
    'dash.subtitle':    'Analyse commerciale · Sougui.TN · Power BI Interactive',
    'dash.live':        'Données en direct',
    'dash.open_pbi':    'Ouvrir Power BI',
    'dash.kpi.ca':      'Chiffre d\'Affaires',
    'dash.kpi.ca_ht':   'CA HT (TND)',
    'dash.kpi.ca_ttc':  'CA TTC (TND)',
    'dash.kpi.orders':  'Commandes',
    'dash.kpi.clients': 'Clients actifs',
    'dash.kpi.margin':  'Marge moyenne',
    'dash.kpi.margin_rate':  'Taux de Marge',
    'dash.kpi.total_margin': 'Marge Totale',
    'dash.kpi.loading': 'Chargement des KPIs…',
    'dash.kpi.error':   'Impossible de charger les KPIs.',
    'dash.kpi.flask_error': 'Flask non connecté',
    'dash.kpi.retry':   'Réessayer',
    'dash.reco.title':  'Recommandations IA',
    'dash.reco.promo':  'Produits à promouvoir',
    'dash.reco.promo_tab':   'À Promouvoir',
    'dash.reco.promo_hint':  'Ces produits sont en stock mais ont moins de 5 ventes. Pensez à une promotion !',
    'dash.reco.promo_action':'Promouvoir →',
    'dash.reco.unsold': 'Jamais vendus',
    'dash.reco.unsold_tab':   'Jamais Vendus',
    'dash.reco.unsold_hint':  'Ces produits n\'ont jamais été vendus. Vérifiez leur visibilité ou retirez-les du catalogue.',
    'dash.reco.unsold_action':'Revoir →',
    'dash.reco.stock':  'Rupture de stock',
    'dash.reco.stock_tab':   'Rupture Demandée',
    'dash.reco.stock_hint':  'Ces produits sont en rupture mais génèrent des réclamations. Réapprovisionnez vite !',
    'dash.reco.stock_action':'Réapprovisionner →',
    'dash.reco.sales':     'ventes',
    'dash.reco.complaints':'réclamations',
    'dash.reco.loading':'Chargement des recommandations…',
    'dash.pbi.loading': 'Chargement du dashboard Power BI...',
    'dash.pbi.secure':  'Connexion sécurisée · ESPRIT tenant',

    // Prediction
    'pred.title':       'Prédiction des Ventes',
    'pred.subtitle':    'Modèle ARIMA · Forecast mensuel · Sougui.TN',
    'pred.method':      'Méthode',
    'pred.periods':     'Mois à prévoir',
    'pred.history':     'Historique',
    'pred.refresh':     '↻ Actualiser',
    'pred.computing':   'Calcul…',
    'pred.months3':     '3 mois',
    'pred.months6':     '6 mois',
    'pred.months12':    '12 mois',
    'pred.months24':    '24 mois',
    'pred.training':    'Entraînement du modèle',
    'pred.flask_hint':  'Vérifiez que Flask est lancé sur le port 5000',
    'pred.retry':       'Réessayer',
    'pred.model':       'Modèle :',
    'pred.stat.avg_actual':    'CA moyen historique',
    'pred.stat.avg_forecast':  'CA moyen prévu',
    'pred.stat.trend':         'Tendance prévue',
    'pred.stat.forecast_count':'Mois prévus',
    'pred.chart.title':    'Évolution du Chiffre d\'Affaires HT',
    'pred.chart.actual':   'Réel',
    'pred.chart.forecast': 'Prévu',
    'pred.chart.interval': 'Intervalle confiance',
    'pred.table.title':    'Prévisions Détaillées',
    'pred.table.month':    'Mois',
    'pred.table.actual':   'CA Réel',
    'pred.table.forecast': 'CA Prévu',
    'pred.table.lower':    'Borne basse',
    'pred.table.upper':    'Borne haute',
    'pred.table.status':   'Statut',
    'pred.status.forecast':'Prévision',
    'pred.status.actual':  'Réel',
    'pred.top.title':      'Top Produits — Prévision',
    'pred.top.hist_ca':    'CA historique :',
    'pred.top.next_month': 'Mois prochain',

    // Intelligence
    'ia.title':         'Intelligence IA',
    'ia.subtitle':      'Analyse d\'image · Tendances marché · Suggestions produits',
    'ia.powered':       'Propulsé par Ollama · LLaVA',
    'ia.tab.image':     'Analyse Image',
    'ia.tab.trends':    'Tendances Marché',
    'ia.tab.ideas':     'Nouvelles Idées',
    // Image Analysis
    'ia.image.upload.title':  'Déposez ou cliquez pour uploader',
    'ia.image.upload.hint':   'Photo d\'un produit artisanal à analyser',
    'ia.image.change':        'Changer l\'image',
    'ia.image.name.label':    'Nom / type du produit',
    'ia.image.name.optional': '(optionnel mais recommandé)',
    'ia.image.name.placeholder':'Ex : Fouta de bain, Bougie parfumée, Vase en céramique...',
    'ia.image.name.hint':     'Décrivez le produit pour que l\'IA propose un prix plus précis.',
    'ia.image.analyse':       'Analyser avec LLaVA',
    'ia.image.analysing':     'Analyse en cours...',
    'ia.image.score':         'Score de potentiel',
    'ia.image.suggested_name':'Nom suggéré',
    'ia.image.category':      'Catégorie',
    'ia.image.price_range':   'Fourchette de prix',
    'ia.image.monthly_sales': 'Ventes estimées',
    'ia.image.per_month':     '/mois',
    'ia.image.potential':     'Potentiel de vente :',
    'ia.image.strengths':     'Points forts',
    'ia.image.improvements':  'À améliorer',
    'ia.image.recommendations':'Recommandations',
    // Tendances
    'ia.trends.title':    'Tendances marché en temps réel',
    'ia.trends.sub':      'Ollama analyse le marché tunisien et compare avec ton catalogue',
    'ia.trends.refresh':  'Actualiser',
    'ia.trends.searching':'Recherche...',
    'ia.trends.loading':  'Recherche des tendances du marché tunisien...',
    'ia.trends.rising':   'Catégories en hausse',
    'ia.trends.falling':  'Catégories en baisse',
    'ia.trends.global':   'Tendances globales',
    'ia.trends.events':   'Événements & saisonnalité',
    'ia.trends.vs_catalog':'Analyse vs ton catalogue',
    'ia.trends.actions':  'Actions immédiates',
    // Suggestions produits
    'ia.sug.title':       'Nouveaux produits à lancer',
    'ia.sug.sub':         'Basé sur les gaps de ton catalogue et les tendances marché',
    'ia.sug.regenerate':  'Regénérer',
    'ia.sug.analysing':   'Analyse...',
    'ia.sug.loading':     'Analyse du catalogue et identification des opportunités...',
    'ia.sug.strategic':   'Résumé stratégique',
    'ia.sug.priority_cat':'Catégorie prioritaire',
    'ia.sug.gap':         'Gap identifié',
    'ia.sug.top5':        'Top 5 produits à lancer',
    'ia.sug.potential':   'Potentiel',
    // Erreurs fallback
    'ia.image.error_default': 'Erreur lors de l\'analyse. Vérifiez qu\'Ollama est lancé avec le modèle llava.',
    'ia.trends.error_default':'Erreur lors de la recherche des tendances.',
    'ia.sug.error_default':   'Erreur lors de la génération des suggestions.',

    // Chatbot — Sidebar
    'chat.title':       'Assistant IA',
    'chat.sub':         'Ollama · llama3.2',
    'chat.suggestions': 'Questions suggérées',
    'chat.capabilities':'Capacités analytiques',

    // Chatbot — Questions suggérées
    'chat.q1':  'Quel est le CA total ?',
    'chat.q2':  'Quel est le CA par année ?',
    'chat.q3':  'Quel est le CA par catégorie ?',
    'chat.q4':  'Quels sont les 5 produits les plus vendus ?',
    'chat.q5':  'Quels produits ne se vendent pas du tout ?',
    'chat.q6':  'Quels produits sont en rupture de stock ?',
    'chat.q7':  'Quels sont les meilleurs clients ?',
    'chat.q8':  'Combien de clients actifs avons-nous ?',
    'chat.q9':  'Quelle ville génère le plus de livraisons ?',
    'chat.q10': 'Quels sont les principaux motifs de réclamations ?',
    'chat.q11': 'Quels produits génèrent le plus de réclamations ?',
    'chat.q12': 'Quels modes de paiement sont les plus utilisés ?',
    'chat.q13': 'Quel est le taux de marge moyen ?',
    'chat.q14': 'Quel est le CA par trimestre ?',

    // Chatbot — Capacités
    'chat.cap1': 'Agrégations dynamiques (SUM, AVG…)',
    'chat.cap2': 'Filtrage par période, produit, ville',
    'chat.cap3': 'Détection de seuils KPI',
    'chat.cap4': 'Analyse comparative N vs N-1',
    'chat.cap5': 'SQL généré automatiquement',

    // Chatbot — Textes UI
    'chat.header.title': 'Assistant Décisionnel IA — Sougui.TN',
    'chat.header.sub':   'Posez vos questions en français · SQL généré automatiquement · Données réelles',
    'chat.status':       'En ligne',
    'chat.welcome.hi':   'Bonjour !',
    'chat.welcome.text': 'Je suis votre assistant BI connecté au Data Warehouse de Sougui.TN. Posez-moi une question sur vos ventes, commandes, livraisons ou réclamations.',
    'chat.loading':      'Génération SQL en cours…',
    'chat.sql.label':    'SQL GÉNÉRÉ',
    'chat.results':      'Résultats',
    'chat.line':         'ligne',
    'chat.lines':        'lignes',
    'chat.more_rows':    'lignes supplémentaires non affichées',
    'chat.rec.header':   'Recommandation',
    'chat.placeholder':  'Posez une question… ex : Quel est le CA total par catégorie ?',
    'chat.hint':         'Entrée pour envoyer · Shift+Entrée pour un saut de ligne',
    'chat.error':        'Erreur de connexion au backend Flask. Vérifiez que le serveur est lancé.',
    'chat.default_res':  'Voici les résultats.',

    // Colonnes de table
    'col.yearr':          'Année',        'col.annee':          'Année',
    'col.month':          'N° Mois',      'col.num_mois':       'N° Mois',
    'col.monthname':      'Mois',         'col.mois':           'Mois',
    'col.mois_nom':       'Mois',         'col.dayname':        'Jour',
    'col.ca_total':       'CA Total (TND)',
    'col.ca_annuel':      'CA Annuel (TND)',   'col.ca_annuelle': 'CA Annuel (TND)',
    'col.ca_ht':          'CA HT (TND)',       'col.ca_ttc':      'CA TTC (TND)',
    'col.revenu_ht':      'Revenu HT (TND)',   'col.revenu_moyen':'Revenu Moyen (TND)',
    'col.montant_ht':     'Montant HT (TND)',  'col.montant_ttc': 'Montant TTC (TND)',
    'col.nb_commandes':   'Nb Commandes',      'col.nb_ventes':   'Nb Ventes',
    'col.nb_reclamations':'Nb Réclamations',   'col.nb_livraisons':'Nb Livraisons',
    'col.nom':            'Produit',           'col.categorie':   'Catégorie',
    'col.prix':           'Prix (TND)',        'col.rating':      'Note',
    'col.ville':          'Ville',             'col.region':      'Région',
    'col.quantite':       'Quantité',          'col.qte_retournee':'Qté Retournée',
    'col.total':          'Total (TND)',
  },
  en: {
    // Navbar
    'nav.dashboard':    'Dashboard',
    'nav.prediction':   'ML Predictions',
    'nav.intelligence': 'AI Intelligence',
    'nav.chat':         'AI Assistant',
    'nav.connected':    'Connected',
    'nav.theme.dark':   'Dark mode',
    'nav.theme.light':  'Light mode',

    // Dashboard
    'dash.title':       'Dashboard',
    'dash.subtitle':    'Business analytics · Sougui.TN · Interactive Power BI',
    'dash.live':        'Live data',
    'dash.open_pbi':    'Open Power BI',
    'dash.kpi.ca':      'Revenue',
    'dash.kpi.ca_ht':   'Revenue excl. Tax (TND)',
    'dash.kpi.ca_ttc':  'Revenue incl. Tax (TND)',
    'dash.kpi.orders':  'Orders',
    'dash.kpi.clients': 'Active clients',
    'dash.kpi.margin':  'Avg margin',
    'dash.kpi.margin_rate':  'Margin Rate',
    'dash.kpi.total_margin': 'Total Margin',
    'dash.kpi.loading': 'Loading KPIs…',
    'dash.kpi.error':   'Unable to load KPIs.',
    'dash.kpi.flask_error': 'Flask not connected',
    'dash.kpi.retry':   'Retry',
    'dash.reco.title':  'AI Recommendations',
    'dash.reco.promo':  'Products to promote',
    'dash.reco.promo_tab':   'To Promote',
    'dash.reco.promo_hint':  'These products are in stock but have fewer than 5 sales. Consider a promotion!',
    'dash.reco.promo_action':'Promote →',
    'dash.reco.unsold': 'Never sold',
    'dash.reco.unsold_tab':   'Never Sold',
    'dash.reco.unsold_hint':  'These products have never been sold. Check their visibility or remove them from the catalogue.',
    'dash.reco.unsold_action':'Review →',
    'dash.reco.stock':  'Out of stock',
    'dash.reco.stock_tab':   'Out of Stock',
    'dash.reco.stock_hint':  'These products are out of stock but generate complaints. Restock quickly!',
    'dash.reco.stock_action':'Restock →',
    'dash.reco.sales':     'sales',
    'dash.reco.complaints':'complaints',
    'dash.reco.loading':'Loading recommendations…',
    'dash.pbi.loading': 'Loading Power BI dashboard...',
    'dash.pbi.secure':  'Secure connection · ESPRIT tenant',

    // Prediction
    'pred.title':       'Sales Prediction',
    'pred.subtitle':    'ARIMA Model · Monthly Forecast · Sougui.TN',
    'pred.method':      'Method',
    'pred.periods':     'Months to forecast',
    'pred.history':     'History',
    'pred.refresh':     '↻ Refresh',
    'pred.computing':   'Computing…',
    'pred.months3':     '3 months',
    'pred.months6':     '6 months',
    'pred.months12':    '12 months',
    'pred.months24':    '24 months',
    'pred.training':    'Training model',
    'pred.flask_hint':  'Check that Flask is running on port 5000',
    'pred.retry':       'Retry',
    'pred.model':       'Model:',
    'pred.stat.avg_actual':    'Avg historical revenue',
    'pred.stat.avg_forecast':  'Avg forecasted revenue',
    'pred.stat.trend':         'Forecasted trend',
    'pred.stat.forecast_count':'Forecasted months',
    'pred.chart.title':    'Revenue (Excl. Tax) Evolution',
    'pred.chart.actual':   'Actual',
    'pred.chart.forecast': 'Forecast',
    'pred.chart.interval': 'Confidence interval',
    'pred.table.title':    'Detailed Forecasts',
    'pred.table.month':    'Month',
    'pred.table.actual':   'Actual Revenue',
    'pred.table.forecast': 'Forecast Revenue',
    'pred.table.lower':    'Lower bound',
    'pred.table.upper':    'Upper bound',
    'pred.table.status':   'Status',
    'pred.status.forecast':'Forecast',
    'pred.status.actual':  'Actual',
    'pred.top.title':      'Top Products — Forecast',
    'pred.top.hist_ca':    'Historical revenue:',
    'pred.top.next_month': 'Next month',

    // Intelligence
    'ia.title':         'AI Intelligence',
    'ia.subtitle':      'Image analysis · Market trends · Product suggestions',
    'ia.powered':       'Powered by Ollama · LLaVA',
    'ia.tab.image':     'Image Analysis',
    'ia.tab.trends':    'Market Trends',
    'ia.tab.ideas':     'New Ideas',
    // Image Analysis
    'ia.image.upload.title':  'Drop or click to upload',
    'ia.image.upload.hint':   'Photo of a craft product to analyse',
    'ia.image.change':        'Change image',
    'ia.image.name.label':    'Product name / type',
    'ia.image.name.optional': '(optional but recommended)',
    'ia.image.name.placeholder':'E.g. Bath towel, Scented candle, Ceramic vase...',
    'ia.image.name.hint':     'Describe the product so the AI can suggest a more accurate price.',
    'ia.image.analyse':       'Analyse with LLaVA',
    'ia.image.analysing':     'Analysing...',
    'ia.image.score':         'Potential score',
    'ia.image.suggested_name':'Suggested name',
    'ia.image.category':      'Category',
    'ia.image.price_range':   'Price range',
    'ia.image.monthly_sales': 'Estimated sales',
    'ia.image.per_month':     '/month',
    'ia.image.potential':     'Sales potential:',
    'ia.image.strengths':     'Strengths',
    'ia.image.improvements':  'To improve',
    'ia.image.recommendations':'Recommendations',
    // Tendances
    'ia.trends.title':    'Real-time market trends',
    'ia.trends.sub':      'Ollama analyses the Tunisian market and compares with your catalogue',
    'ia.trends.refresh':  'Refresh',
    'ia.trends.searching':'Searching...',
    'ia.trends.loading':  'Searching Tunisian market trends...',
    'ia.trends.rising':   'Rising categories',
    'ia.trends.falling':  'Falling categories',
    'ia.trends.global':   'Global trends',
    'ia.trends.events':   'Events & seasonality',
    'ia.trends.vs_catalog':'Analysis vs your catalogue',
    'ia.trends.actions':  'Immediate actions',
    // Product Suggestions
    'ia.sug.title':       'New products to launch',
    'ia.sug.sub':         'Based on your catalogue gaps and market trends',
    'ia.sug.regenerate':  'Regenerate',
    'ia.sug.analysing':   'Analysing...',
    'ia.sug.loading':     'Analysing catalogue and identifying opportunities...',
    'ia.sug.strategic':   'Strategic summary',
    'ia.sug.priority_cat':'Priority category',
    'ia.sug.gap':         'Identified gap',
    'ia.sug.top5':        'Top 5 products to launch',
    'ia.sug.potential':   'Potential',
    // Fallback errors
    'ia.image.error_default': 'Analysis error. Make sure Ollama is running with the llava model.',
    'ia.trends.error_default':'Error while fetching market trends.',
    'ia.sug.error_default':   'Error while generating suggestions.',

    // Chatbot — Sidebar
    'chat.title':       'AI Assistant',
    'chat.sub':         'Ollama · llama3.2',
    'chat.suggestions': 'Suggested questions',
    'chat.capabilities':'Analytical capabilities',

    // Chatbot — Suggested questions
    'chat.q1':  'What is the total revenue?',
    'chat.q2':  'What is the revenue by year?',
    'chat.q3':  'What is the revenue by category?',
    'chat.q4':  'What are the top 5 best-selling products?',
    'chat.q5':  'Which products have never been sold?',
    'chat.q6':  'Which products are out of stock?',
    'chat.q7':  'Who are the best customers?',
    'chat.q8':  'How many active customers do we have?',
    'chat.q9':  'Which city generates the most deliveries?',
    'chat.q10': 'What are the main complaint reasons?',
    'chat.q11': 'Which products generate the most complaints?',
    'chat.q12': 'Which payment methods are most used?',
    'chat.q13': 'What is the average margin rate?',
    'chat.q14': 'What is the revenue by quarter?',

    // Chatbot — Capabilities
    'chat.cap1': 'Dynamic aggregations (SUM, AVG…)',
    'chat.cap2': 'Filtering by period, product, city',
    'chat.cap3': 'KPI threshold detection',
    'chat.cap4': 'Comparative analysis Y vs Y-1',
    'chat.cap5': 'Automatically generated SQL',

    // Chatbot — UI texts
    'chat.header.title': 'AI Decision Assistant — Sougui.TN',
    'chat.header.sub':   'Ask your questions · Auto-generated SQL · Real data',
    'chat.status':       'Online',
    'chat.welcome.hi':   'Hello!',
    'chat.welcome.text': 'I am your BI assistant connected to the Sougui.TN Data Warehouse. Ask me about your sales, orders, deliveries or complaints.',
    'chat.loading':      'Generating SQL…',
    'chat.sql.label':    'GENERATED SQL',
    'chat.results':      'Results',
    'chat.line':         'row',
    'chat.lines':        'rows',
    'chat.more_rows':    'additional rows not shown',
    'chat.rec.header':   'Recommendation',
    'chat.placeholder':  'Ask a question… e.g. What is the total revenue by category?',
    'chat.hint':         'Enter to send · Shift+Enter for a new line',
    'chat.error':        'Cannot connect to the Flask backend. Make sure the server is running.',
    'chat.default_res':  'Here are the results.',

    // Table columns
    'col.yearr':          'Year',          'col.annee':          'Year',
    'col.month':          'Month #',       'col.num_mois':       'Month #',
    'col.monthname':      'Month',         'col.mois':           'Month',
    'col.mois_nom':       'Month',         'col.dayname':        'Day',
    'col.ca_total':       'Total Revenue (TND)',
    'col.ca_annuel':      'Annual Revenue (TND)', 'col.ca_annuelle': 'Annual Revenue (TND)',
    'col.ca_ht':          'Revenue excl. Tax (TND)', 'col.ca_ttc':  'Revenue incl. Tax (TND)',
    'col.revenu_ht':      'Revenue HT (TND)',    'col.revenu_moyen': 'Avg Revenue (TND)',
    'col.montant_ht':     'Amount excl. Tax (TND)', 'col.montant_ttc':'Amount incl. Tax (TND)',
    'col.nb_commandes':   'Orders',        'col.nb_ventes':      'Sales',
    'col.nb_reclamations':'Complaints',    'col.nb_livraisons':  'Deliveries',
    'col.nom':            'Product',       'col.categorie':      'Category',
    'col.prix':           'Price (TND)',   'col.rating':         'Rating',
    'col.ville':          'City',          'col.region':         'Region',
    'col.quantite':       'Quantity',      'col.qte_retournee':  'Returned Qty',
    'col.total':          'Total (TND)',
  }
};

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private _isDark = new BehaviorSubject<boolean>(false);
  private _lang   = new BehaviorSubject<Lang>('fr');

  isDark$ = this._isDark.asObservable();
  lang$   = this._lang.asObservable();

  constructor() {
    const savedTheme = localStorage.getItem('sougui-theme');
    const savedLang  = localStorage.getItem('sougui-lang') as Lang | null;
    if (savedTheme === 'dark') this.setDark(true);
    if (savedLang === 'en')    this.setLang('en');
  }

  get isDark(): boolean { return this._isDark.value; }
  get lang(): Lang      { return this._lang.value; }

  toggleTheme(): void { this.setDark(!this._isDark.value); }
  toggleLang():  void { this.setLang(this._lang.value === 'fr' ? 'en' : 'fr'); }

  setDark(dark: boolean): void {
    this._isDark.next(dark);
    localStorage.setItem('sougui-theme', dark ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  }

  setLang(lang: Lang): void {
    this._lang.next(lang);
    localStorage.setItem('sougui-lang', lang);
  }

  t(key: string): string {
    return TRANSLATIONS[this._lang.value][key] ?? key;
  }
}

