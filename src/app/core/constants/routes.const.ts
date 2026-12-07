/** Central route paths so links and redirects never drift out of sync. */
export const APP_ROUTES = {
  login: '/login',
  signup: '/signup',
  dashboard: '/dashboard',
  topics: '/topics',
  admin: '/admin',
  adminTopic: '/admin/topics',
} as const;
