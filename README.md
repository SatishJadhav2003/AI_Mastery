# AI Mastery

Angular 18 + Supabase + Tailwind CSS. Installable PWA (same link for web and phone).

## Setup

1. `npm install`
2. Copy `src/environments/environment.example.ts` to `environment.ts` (set `production: true`) and
   `environment.development.ts` in the same folder, then fill in your Supabase **Project URL** and
   **publishable key** (Dashboard → Project Settings → API). Both files are git-ignored.
3. In Supabase → SQL Editor, run the files in `supabase/migrations/` in order:
   `001_profiles.sql`, `002_topics.sql`, optionally `003_seed_sample.sql` (sample module with 2 topics),
   `004_grants.sql` (table permissions for signed-in users), `005_interview.sql` (Phase 3),
   optionally `006_seed_questions.sql` (sample interview questions), and `007_tests.sql` (Phase 4 tests + content lock).
4. `npm start` → http://localhost:4200
5. Sign up in the app, then make yourself admin in the SQL Editor:
   ```sql
   update public.profiles set is_admin = true where email = 'you@example.com';
   ```

Email confirmation is controlled in Supabase → Authentication → Sign In / Providers → Email ("Confirm email").
The app handles both: with it on, sign-up shows a "check your inbox" screen.

## AI feedback (Grok) — Edge Function

Learners' interview answers are graded by Grok (xAI) through the Supabase Edge Function
`supabase/functions/ai-answer-feedback`. The xAI key lives only in Supabase secrets.

1. Supabase → **Edge Functions** → **Deploy a new function** → **Via editor**.
   Name it exactly `ai-answer-feedback`, paste `supabase/functions/ai-answer-feedback/index.ts`, deploy.
2. Open the function's **Details / Settings** and turn **off** "Verify JWT" (the function checks the user's session itself).
3. Supabase → **Edge Functions** → **Secrets** → add `XAI_API_KEY` = your key from console.x.ai.
   Optional: `XAI_MODEL` (default `grok-4.20-0309-non-reasoning`), `AI_DAILY_LIMIT` (default `20`).

Phase 4 adds a second function, `ai-grade-short-answer` (suggests scores for short test answers).
Deploy it the same way (same name as the folder, "Verify JWT" off); it uses the same `XAI_API_KEY` secret.

CLI alternative: `supabase functions deploy ai-answer-feedback --no-verify-jwt` and `supabase secrets set XAI_API_KEY=...`.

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
