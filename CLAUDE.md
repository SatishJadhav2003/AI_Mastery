# AI Mastery — Project Guide

> Read this first. It explains what the app is, how it's built, where everything lives,
> and the rules/gotchas learned while building it. Phase specs live in `Docs/`.

## 1. What this app is
A private learning platform where the owner (**admin**) teaches friends (**learners**) the AI skills the job market actually needs.

- **Topics**: modules → topics → content blocks (Markdown text, embedded YouTube, quick notes). Learners mark topics complete; progress % on the dashboard.
- **Interview prep**: interview questions per topic. Learners write an answer (optional), reveal the reference answer, self-rate, bookmark, and **submit for review** → AI feedback (Grok) runs automatically + admin writes a review.
- **Module access**: publishing a module makes it *available*; each learner sees only modules unlocked for them (Admin → **Users**). Finishing every published topic in a module auto-unlocks the next published module (DB trigger).
- **Daily tasks** (`/daily`, Admin → Daily): daily plans (India time) — **several per day allowed**, each with its own audience; a learner's plans for one day are combined into one Today view (`DayView.plans`) — with items — topic / interview question / test / custom content (markdown + optional YouTube + optional written response). Audience all or selected learners. Items auto-complete via DB triggers when the learner does the real thing anywhere in the app; custom items via "Mark done". Late completion allowed. A popup (once/day/device) + banner remind learners; **streak** 🔥 = consecutive task days completed on time (days without a task don't break it).
- **Tests**: admin builds tests (single / multi / true-false / short answer), assigns to **all learners** or **specific learners**. A **required** test **locks the whole app** (except dashboard/tests) until the learner **passes**. Unlimited retakes with a 10-minute break. Short answers get an AI-suggested score; admin confirms.
- **Live**: https://ai.satishjadhav.in (InfinityFree, Apache). Installable PWA.

Status: Phases 1–4 done (`Docs/phase1.md` … `Docs/phase4.md`). **Phase 5 (planned)**: daily streak, activity history, per-learner admin reports, profile page, notifications.

## 2. Tech stack
| Area | Choice |
|---|---|
| Frontend | **Angular 18** standalone components, **signals**, new control flow (`@if/@for/@switch/@let`), lazy routes |
| Styling | **Tailwind CSS 3** + `@tailwindcss/typography`; reusable classes in `src/styles.css` |
| Backend | **Supabase** (Postgres + Auth email/password + RLS + Edge Functions) via `@supabase/supabase-js` 2 |
| AI | **Grok (xAI)** via Supabase Edge Functions, xAI **Responses API** (`https://api.x.ai/v1/responses`) with JSON-schema output. Default model `grok-4.20-0309-non-reasoning` (override with `XAI_MODEL` secret) |
| Markdown | `marked` + `marked-highlight` + `highlight.js` (core + selected languages) + `DOMPurify` |
| PWA | `@angular/service-worker` (`ngsw-config.json`, `public/manifest.webmanifest`) |
| Hosting | InfinityFree (Apache) with `public/.htaccess` |

**Theme**: Primary Electric Indigo `#6366F1`, Secondary Tech Cyan `#06B6D4`, light bg `#F8FAFC`, dark bg `#080D1A`. Fonts Inter + JetBrains Mono. Radius 10–16px (`rounded-control` / `rounded-card`). **Light theme is default**; dark via `.dark` class on `<html>` (toggle remembered in `localStorage` key `aim-theme`).

## 3. Commands
```bash
npm install
npm start                                   # dev server http://localhost:4200 (service worker disabled in dev)
npx ng build                                # production build (default config) → dist/ai-mastery/browser
npx ng build --configuration production     # same, explicit
```
Deploy: upload **contents** of `dist/ai-mastery/browser/` (incl. hidden `.htaccess`) to the subdomain root (`htdocs`). After a deploy, already-installed clients update on next reopen.

## 4. Environment & secrets
- `src/environments/environment.ts` (prod) and `environment.development.ts` (dev) are **git-ignored**. Copy `environment.example.ts` and fill `supabase.url` + `supabase.anonKey` (the Supabase **publishable** key — safe in the browser; RLS protects data).
- Never commit real keys. The repo history was rewritten once to remove them.
- Edge Function secrets (Supabase → Edge Functions → Secrets): `XAI_API_KEY` (required), `XAI_MODEL`, `XAI_STT_MODEL`, `VOICE_DAILY_LIMIT` (default 60), `AI_DAILY_LIMIT` (default 20), `SERVICE_ROLE_KEY` (only if the runtime doesn't inject one).
- Supabase **Auth → URL Configuration**: Site URL `https://ai.satishjadhav.in`; Redirect URLs `https://ai.satishjadhav.in/**` and `http://localhost:4200/**` (otherwise confirmation emails link to localhost).
- Make a user admin: `update public.profiles set is_admin = true where email = '...';`

## 5. Folder structure
```
src/
  index.html            # no-flash theme script, PWA meta, manifest link (crossorigin=use-credentials)
  styles.css            # Tailwind layers + reusable classes (.card .btn .btn-primary .btn-ghost .form-input .form-label .form-error .link), markdown + highlight.js theme
  environments/         # environment.example.ts (committed) + real files (ignored)
  app/
    app.routes.ts       # top-level routes (see §6)
    app.config.ts       # router (withComponentInputBinding), service worker
    core/               # singletons — no UI
      constants/routes.const.ts     # APP_ROUTES paths — use these, don't hardcode
      guards/                       # authGuard, guestGuard, adminGuard, contentLockGuard, unsavedChangesGuard
      models/                       # content / interview / test / profile / toast types (barrel: models/index.ts)
      services/
        supabase.service.ts         # the ONE Supabase client (.client)
        auth.service.ts             # session/profile/user/userId/isAdmin signals; ready promise
        theme.service.ts            # light/dark
        toast.service.ts            # toasts: success/error/warning/info
        confirm.service.ts          # await confirm.ask({...}) → boolean
        content.service.ts          # modules/topics/blocks CRUD + reorder
        catalog.service.ts          # cached modules+topics for learner pages (publicModules, orderedTopics, neighbours)
        progress.service.ts         # user_topic_progress cache (completed / last viewed)
        interview.service.ts        # questions, learner answers/reviews/AI feedback/bookmarks, admin reviews
        test.service.ts             # tests, attempts (RPCs), pending-lock, admin builder/results
        admin-users.service.ts      # admin: all learners' progress/tests/answers/streaks + grant/revoke module access
        voice.service.ts            # record format pick + transcribe() via voice-transcribe; appendSpoken()
        daily.service.ts            # daily tasks: learner plans/completions/streak + admin planner CRUD
      utils/                        # daily (istDate, dayViews, computeStreak), error-message (Supabase error → friendly), slugify, youtube id parser, progress-stats, time (formatDuration, seededShuffle)
    shared/
      components/       # icon (SVG set — add names in ICONS), logo, modal (bottom-sheet on phones), confirm-dialog,
                        # toast-container, markdown-viewer (+ markdown.ts), markdown-editor (CVA), youtube-player (click-to-load, nocookie),
                        # progress-bar, progress-ring, skeleton, empty-state, difficulty-badge, status-pill, theme-toggle,
                        # question-card (learner interview question widget), voice-input (🎤 record → Grok STT → emits text)
      validators/       # password-match
    layouts/
      auth-layout/      # login/signup shell
      main-layout/      # sidebar (desktop), top bar + ☰ slide-in menu + bottom nav (mobile); nav-items.ts
    features/           # one folder per feature, lazy-loaded
      auth/             # login, signup, auth.routes.ts
      dashboard/        # progress ring, continue learning, interview readiness, required-test lock card
      topics/           # topic-list, topic-detail (blocks + interview questions + complete/prev/next)
      interview/        # interview-prep (question bank, filters, practice mode)
      tests/            # my-tests, test-overview (intro / lock screen), test-attempt (player + result)
      daily/            # Today page (/daily, /daily/:day): today's items, streak, earlier days
      admin/            # admin-tabs (Content|Questions|Reviews|Tests), content-manager, topic-editor, block-editor,
                        # question-manager, questions (all), reviews (queue), tests/{test-list,test-builder,test-question-form,test-results},
                        # users/{user-list,user-detail} (learner progress + module access), daily/{daily-list,daily-builder}
public/                 # copied as-is into the build: .htaccess, manifest.webmanifest, icons/ (app icons 72–512 + apple-touch-icon), favicon.ico/-16/-32
branding/               # logo-source.png (2048px original). Icons in public/ are generated from it (logo cropped from its frame onto navy #0D1421, ~70% size for Android's maskable safe zone) — regenerate all sizes if the logo changes. Don't put the 5 MB source in public/.
supabase/
  migrations/           # run IN ORDER in Supabase SQL Editor (no CLI migrations used)
  functions/            # Edge Functions (deployed via dashboard editor, Verify JWT OFF)
  config.toml           # CLI config (verify_jwt=false for both functions)
Docs/                   # aboutproject.md + phaseN.md specs/decisions
```

## 6. Routes
| Path | Guard | Component |
|---|---|---|
| `''` | — | redirect → `dashboard` (**must be first**, else `/` renders the empty auth layout) |
| `/login`, `/signup` | guestGuard | auth layout |
| `/dashboard` | authGuard | DashboardComponent |
| `/topics`, `/topics/:slug` | authGuard + **contentLockGuard** | topic list / detail |
| `/interview` | authGuard + **contentLockGuard** | InterviewPrepComponent |
| `/daily`, `/daily/:day` | authGuard | DailyComponent (learners; "Today" nav item hidden for admins) |
| `/tests`, `/tests/:id`, `/tests/:id/attempt/:attemptId` | authGuard | my tests / intro-lock screen / player+result |
| `/admin` (+ `daily`, `daily/:id`, `users`, `users/:id`, `topics/:id`, `questions`, `reviews?question=`, `tests`, `tests/:id`, `tests/:id/results`) | adminGuard | admin pages (topic editor has unsaved-changes guard) |

Route params/query params bind to component `input()`s (`withComponentInputBinding`).

## 7. Database (Supabase)
Migrations (run in order): `001_profiles` → `002_topics` → `003_seed_sample` (optional) → `004_grants` → `005_interview` → `006_seed_questions` (optional) → `007_tests` → `008_module_access` → `009_daily_tasks` → `010_daily_multi` → `011_voice_usage`.

| Table | Purpose |
|---|---|
| `profiles` | id (= auth user), email, full_name, avatar_url, **is_admin**, created_at. Auto-created by trigger on sign-up |
| `modules`, `topics`, `topic_blocks` | curriculum; `is_published` on module & topic; block `type` text/video/notes, `content` = markdown or YouTube ID |
| `user_topic_progress` | completed_at, last_viewed_at per user/topic. Trigger `auto_unlock_next_module` grants the next module when a module is fully completed |
| `daily_plans`, `daily_items`, `daily_assignees` | daily tasks (many per `day`); admin-managed, learners read published plans with `day <= today_ist()` assigned to them |
| `voice_usage` | per-learner daily count + seconds of voice transcriptions — written **only** by the `voice-transcribe` Edge Function |
| `daily_item_completions` | written **only** by triggers/`sync_my_daily()`/`complete_daily_item()` |
| `user_module_access` | which learner can open which module (`source` manual/auto). Admin-managed; learners read own |
| `interview_questions` | per topic; reference `answer`, difficulty, type, tags[], note, is_published |
| `user_question_answers` | learner's answer, self_rating, revealed_at, submitted_for_review_at |
| `answer_reviews` | admin review (feedback, rating) — learners read only (seen via `mark_reviews_seen()`) |
| `answer_ai_feedback`, `ai_feedback_usage` | written **only** by Edge Function (service role) |
| `user_question_bookmarks` | learner bookmarks |
| `tests` | settings (time limit, pass %, unlock_rule, retake_cooldown_min, audience all/selected, show_answers, is_required, status draft/published/closed, published_at) |
| `test_questions` | question + options (no answers) |
| `test_question_keys` | **answer keys — admin only** (correct, explanation) |
| `test_assignees`, `test_unlock_overrides` | who must take it / manual unlocks |
| `test_attempts`, `test_answers` | written **only via RPC functions** |

Key SQL functions: `is_admin()`, `today_ist()`, `is_daily_assigned()`, `daily_grants()` (daily items grant access to their topic/question/test), `sync_my_daily()`, `complete_daily_item()`, `has_module_access()`, `topic_is_public()` (published **and** learner has module access), `my_locked_modules()` (titles of published-but-locked modules), `question_is_public()`, `is_assigned()`, `has_completed_test()`, `my_pending_tests()`, `has_pending_test()`, `start_test_attempt()`, `save_test_answer()`, `submit_test_attempt()` (grades objective questions), `finalize_attempt()`, `get_attempt_review()` (keys only after pass/close), `admin_grade_answer()`, `consume_ai_quota()` (service role only), `mark_reviews_seen()`.

### Security rules (enforced in DB, not just UI)
- RLS on every table. Learners see only published content and **their own** rows; admins see all.
- **Newer Supabase projects don't auto-grant table privileges** → every migration must `grant ... to authenticated` (see `004_grants.sql`). Missing grants show up as `permission denied for table` (code 42501), which also makes the profile fail to load (user looks like a non-admin).
- Content lock: learning-content SELECT policies include `and not has_pending_test()`.
- Module access: modules policy requires `has_module_access(id)`; topics/blocks/interview questions go through `topic_is_public()` which checks access.
- Test answer keys never reach learners before passing; timer, 10-min retake break and grading run in SQL.
- "All learners" tests apply only to learners whose `profiles.created_at <= tests.published_at` (later sign-ups aren't locked; admin can add them by hand).
- AI scores/feedback written only by Edge Functions; prompts treat learner text as untrusted.

## 8. Edge Functions (`supabase/functions/`)
| Function | Called by | Does |
|---|---|---|
| `ai-answer-feedback` | learner on "Submit for review" (interview) | grades answer vs reference → score 0–10, strengths, gaps, improved answer; daily quota (`AI_DAILY_LIMIT`, admins unlimited) |
| `voice-transcribe` | 🎤 mic button (`app-voice-input`) on interview answers, test short answers, daily responses | multipart `audio` → Grok STT `POST /v1/stt` (`grok-voice-transcribe-2.0`, `language=en`, AI keyterms) → `{ text }`; daily limit `VOICE_DAILY_LIMIT` (default 60, admins unlimited); max ~3 min / 8 MB |
| `ai-grade-short-answer` | learner after test submit + admin "Get AI score suggestions" | fills `ai_score`/`ai_feedback` for short answers (admin confirms points) |

All three verify the user from the `Authorization` bearer token themselves (deploy with **Verify JWT off**), use the service role for writes, and call xAI (feedback/grading use `text.format` JSON schema).

## 9. Coding conventions
- Standalone components only; `inject()`; **signals** + `computed` for state; `input()/output()` APIs.
- One Supabase client: inject `SupabaseService` and use `.client`. Services **throw**; components catch and `toast.error(errorMessage(err))`.
- Use `APP_ROUTES` constants, `ConfirmService` for destructive actions, `ToastService` for feedback.
- Reuse shared components/classes (`card`, `btn-primary`, `form-input`, `app-icon`, `app-modal`, `app-markdown-viewer`, …) before creating new ones.
- Every page must work at **375px** and in **light + dark** (`dark:` variants). Muted text: `text-slate-500 dark:text-slate-400`.
- Inputs are 16px on phones (`text-base sm:text-sm`) to avoid iOS zoom; touch targets ≥40px via `.btn`.
- New SQL: new numbered migration file; include RLS + explicit GRANTs; make it re-runnable (`if not exists`, `drop policy if exists`).

## 10. Gotchas (learned the hard way)
- **Angular class bindings can't contain `/`, `:` or `!`** (`[class.bg-primary/10]` breaks the template). Use `[class]="cond ? 'a b/10' : ''"`.
- **No arrow functions in templates** — use a `computed`.
- `@else if (x; as y)` is not allowed — `as` only on the primary `@if`.
- **Cache-reset effects must track `auth.userId()`** (a string), not `auth.user()`, and skip the first run. Supabase emits `SIGNED_IN` on tab focus; resetting on that wiped loaded data.
- Supabase `onAuthStateChange`: don't `await` Supabase calls inside the callback (defer with `setTimeout`).
- **InfinityFree**: has a JS bot-check (`?i=1`) — requests without its cookie get an HTML page. Manifest link uses `crossorigin="use-credentials"`. PWA install on Android may still be blocked by this host; Cloudflare Pages / Netlify / Vercel are the alternative.
- SPA refresh on Apache needs `public/.htaccess` (rewrite to `index.html`, HTTPS redirect, no-cache for `index.html`/`ngsw*`).
- Supabase built-in email sender: default templates only, low hourly limit; custom SMTP needed to edit templates.
- Admins are never locked by tests and skip the retake break server-side (UI still shows the countdown).

## 11. Git
- Default branch on GitHub: `master` (remote `origin` = github.com/SatishJadhav2003/AI_Mastery).
- Commit messages end with the co-author line used so far. Don't commit `environment.ts` / `environment.development.ts`, `.env*`, `dist/`.
