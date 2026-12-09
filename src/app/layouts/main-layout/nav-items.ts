import { IconName } from '../../shared/components/icon/icon.component';

export interface NavItem {
  label: string;
  icon: IconName;
  path: string;
  adminOnly?: boolean;
  learnerOnly?: boolean;
  comingSoon?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', icon: 'home', path: '/dashboard' },
  { label: 'Today', icon: 'calendar', path: '/daily', learnerOnly: true },
  { label: 'Topics', icon: 'book', path: '/topics' },
  { label: 'Interview Prep', icon: 'mic', path: '/interview' },
  { label: 'Tests', icon: 'clipboard', path: '/tests' },
  { label: 'Admin', icon: 'shield', path: '/admin', adminOnly: true },
];
