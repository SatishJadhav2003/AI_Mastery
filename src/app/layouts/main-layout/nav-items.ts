import { IconName } from '../../shared/components/icon/icon.component';

export interface NavItem {
  label: string;
  icon: IconName;
  path: string;
  adminOnly?: boolean;
  comingSoon?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', icon: 'home', path: '/dashboard' },
  { label: 'Topics', icon: 'book', path: '/topics' },
  { label: 'Interview Prep', icon: 'mic', path: '/interview', comingSoon: true },
  { label: 'Tests', icon: 'clipboard', path: '/tests', comingSoon: true },
  { label: 'Admin', icon: 'shield', path: '/admin', adminOnly: true },
];
