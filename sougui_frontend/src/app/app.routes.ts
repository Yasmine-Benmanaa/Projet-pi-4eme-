import { Routes } from '@angular/router';
import { DashboardComponent }    from './components/dashboard/dashboard.component';
import { ChatbotComponent }      from './components/chatbot/chatbot.component';
import { PredictionComponent }   from './components/prediction/prediction.component';
import { IntelligenceComponent } from './components/intelligence/intelligence.component';
import { MlVentesComponent }     from './components/ml-ventes/ml-ventes.component';
import { DecisionalComponent }       from './components/decisional/decisional.component';

export const routes: Routes = [
  { path: '',              component: DashboardComponent },
  { path: 'chat',          component: ChatbotComponent },
  { path: 'prediction',    component: PredictionComponent },
  { path: 'intelligence',  component: IntelligenceComponent },
  { path: 'ml-ventes',     component: MlVentesComponent },
  { path: 'decisional',        component: DecisionalComponent },
  { path: '**',                redirectTo: '' }
];