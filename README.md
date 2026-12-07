# AI Mastery

Angular 18 + Supabase + Tailwind CSS. Installable PWA (same link for web and phone).

## Setup

1. `npm install`
2. Add your Supabase **Project URL** and **anon key** (Dashboard → Project Settings → API) to
   `src/environments/environment.ts` and `src/environments/environment.development.ts`.
3. In Supabase → SQL Editor, run `supabase/migrations/001_profiles.sql`.
4. `npm start` → http://localhost:4200
5. Sign up in the app, then make yourself admin in the SQL Editor:
   ```sql
   update public.profiles set is_admin = true where email = 'you@example.com';
   ```

Email confirmation is controlled in Supabase → Authentication → Sign In / Providers → Email ("Confirm email").
The app handles both: with it on, sign-up shows a "check your inbox" screen.

## Folder structure

```
src/app/
  core/          singletons: services (supabase, auth, toast), guards, models, constants
  shared/        reusable UI: components (toast-container, logo), validators
  layouts/       page shells (auth-layout)
  features/      one folder per feature, lazy-loaded (auth, dashboard, admin, ...)
supabase/migrations/   SQL to run in Supabase, numbered in order
```

Reusable style classes live in `src/styles.css` (`card`, `form-input`, `btn-primary`, ...).
Toasts: `inject(ToastService).success('Saved')` / `.error()` / `.warning()` / `.info()`.

## PWA

The service worker only runs in production builds: `npm run build`, then serve `dist/ai-mastery/browser`
over HTTPS (any static host) and use "Add to Home Screen" / "Install app".
