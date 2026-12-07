import { Routes } from '@angular/router';

export const TOPIC_ROUTES: Routes = [
  {
    path: '',
    title: 'Topics · AI Mastery',
    loadComponent: () => import('./topic-list/topic-list.component').then((m) => m.TopicListComponent),
  },
  {
    path: ':slug',
    title: 'Topic · AI Mastery',
    loadComponent: () => import('./topic-detail/topic-detail.component').then((m) => m.TopicDetailComponent),
  },
];
