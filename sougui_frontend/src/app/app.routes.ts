import { Routes } from '@angular/router';
import { DashboardComponent }    from './components/dashboard/dashboard.component';
import { ChatbotComponent }      from './components/chatbot/chatbot.component';
import { PredictionComponent }   from './components/prediction/prediction.component';
import { IntelligenceComponent } from './components/intelligence/intelligence.component';
 
export const routes: Routes = [
  { path: '',              component: DashboardComponent },
  { path: 'chat',          component: ChatbotComponent },
  { path: 'prediction',    component: PredictionComponent },
  { path: 'intelligence',  component: IntelligenceComponent },   // ← nouveau
  { path: '**',            redirectTo: '' }
];