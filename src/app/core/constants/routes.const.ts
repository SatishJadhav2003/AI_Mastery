/** Central route paths so links and redirects never drift out of sync. */
export const APP_ROUTES = {
  login: '/login',
  signup: '/signup',
  dashboard: '/dashboard',
  daily: '/daily',
  topics: '/topics',
  interview: '/interview',
  tests: '/tests',
  admin: '/admin',
  adminTopic: '/admin/topics',
  adminQuestions: '/admin/questions',
  adminReviews: '/admin/reviews',
  adminTests: '/admin/tests',
  adminUsers: '/admin/users',
  adminDaily: '/admin/daily',
} as const;
