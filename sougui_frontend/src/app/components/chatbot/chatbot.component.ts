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
  templateUrl: './chatbot.component.html',
  styleUrl: './chatbot.component.css'
})
export class ChatbotComponent implements AfterViewChecked {
  @ViewChild('messagesContainer') private msgContainer!: ElementRef;

  messages: Message[] = [];
  inputText = '';
  isLoading = false;

  suggestions = [
    'Quel est le CA total ?',
    'Quel est le chiffre d\'affaire pour chaque année ?',
    'Quels sont les 5 produits les plus vendus ?',
    'Quel est le taux de marge moyen ?',
    'Combien de commandes par mois ?',
    'Quelle ville génère le plus de revenu ?',
  ];

  capabilities = [
    { label: 'Agrégations dynamiques (SUM, AVG…)', color: '#FF9975' },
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

  formatColumnName(col: string): string {
    const map: Record<string, string> = {
      yearr:          'Année',
      annee:          'Année',
      month:          'N° Mois',
      num_mois:       'N° Mois',
      monthname:      'Mois',
      mois:           'Mois',
      mois_nom:       'Mois',
      dayname:        'Jour',
      ca_total:       'CA Total (TND)',
      ca_annuel:      'CA Annuel (TND)',
      ca_annuelle:    'CA Annuel (TND)',
      ca_ht:          'CA HT (TND)',
      ca_ttc:         'CA TTC (TND)',
      revenu_ht:      'Revenu HT (TND)',
      revenu_moyen:   'Revenu Moyen (TND)',
      montant_ht:     'Montant HT (TND)',
      montant_ttc:    'Montant TTC (TND)',
      nb_commandes:   'Nb Commandes',
      nb_ventes:      'Nb Ventes',
      nb_reclamations:'Nb Réclamations',
      nb_livraisons:  'Nb Livraisons',
      nom:            'Produit',
      categorie:      'Catégorie',
      prix:           'Prix (TND)',
      rating:         'Note',
      ville:          'Ville',
      region:         'Région',
      quantite:       'Quantité',
      qte_retournee:  'Qté Retournée',
      total:          'Total (TND)',
    };
    return map[col.toLowerCase()] ?? col.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }

  private scrollToBottom() {
    try { this.msgContainer.nativeElement.scrollTop = this.msgContainer.nativeElement.scrollHeight; } catch {}
  }
}
