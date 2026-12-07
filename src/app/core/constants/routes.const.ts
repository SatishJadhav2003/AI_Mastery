/** Central route paths so links and redirects never drift out of sync. */
export const APP_ROUTES = {
  login: '/login',
  signup: '/signup',
  dashboard: '/dashboard',
  topics: '/topics',
  interview: '/interview',
  admin: '/admin',
  adminTopic: '/admin/topics',
  adminQuestions: '/admin/questions',
  adminReviews: '/admin/reviews',
} as const;
