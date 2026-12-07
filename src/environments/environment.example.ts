// TEMPLATE — copy this file to:
//   src/environments/environment.ts              (production: true)
//   src/environments/environment.development.ts  (production: false)
// and fill in values from: Supabase Dashboard → Project Settings → API.
// The real files are git-ignored, so keys never reach GitHub.
export const environment = {
  production: false,
  supabase: {
    url: 'YOUR_SUPABASE_URL',
    anonKey: 'YOUR_SUPABASE_PUBLISHABLE_KEY',
  },
};
