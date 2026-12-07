# Phase 2 — Learning Content (Topics) + Progress

## Why this phase next
Everything else in the app (interview questions, tests, streaks, progress %) hangs off **topics**.
So Phase 2 builds the core: the app shell, topics with their content, and tracking what each user has completed.

---

## 1. App shell (main layout)
A shared layout for every signed-in page.

- **Desktop:** left sidebar — Dashboard, Topics, (later: Interview Prep, Tests), Admin (admins only).
- **Mobile:** bottom navigation bar (thumb-friendly, respects iPhone safe area).
- **Top bar:** page title, user avatar/initials menu → Profile, Log out.
- Active link highlight, smooth page transitions.
- Placeholder links for future sections show "Coming soon".

## 2. Topics structure
Two levels, ordered by the admin:

```
Module   (e.g. "LLM Fundamentals")
 └─ Topic (e.g. "Tokens & Embeddings")
      └─ Content blocks, in order:
           • Text       — rich explanation (Markdown, with code blocks)
           • Video      — YouTube link, plays inside the app (embedded)
           • Quick notes — short revision bullets / cheat sheet
```

Each topic also has: title, short description, estimated time (minutes), difficulty (Beginner / Intermediate / Advanced), published/draft status.

## 3. Admin features (`/admin`)
- **Modules:** create, edit, delete, reorder, publish/unpublish.
- **Topics:** create, edit, delete, reorder within a module, move to another module, publish/unpublish.
- **Topic editor:**
  - Add / edit / delete / reorder content blocks (Text, Video, Quick notes).
  - Markdown editor with live preview.
  - Paste any YouTube URL (watch, youtu.be, shorts) → app extracts the video ID and shows a preview.
- Draft topics are visible only to admins.
- Confirmation dialog before any delete.

## 4. User features
- **Topics page (`/topics`):** modules as sections, topic cards showing title, time, difficulty, and a ✓ when completed. Module progress bar (e.g. 3/8 done).
- **Topic page (`/topics/:slug`):**
  - Content blocks rendered in order; Markdown with syntax-highlighted code (JetBrains Mono).
  - YouTube plays inline (privacy-friendly `youtube-nocookie.com` embed, responsive 16:9).
  - Quick notes shown as a highlighted card.
  - **"Mark as complete"** button (toggle).
  - Previous / Next topic buttons.
  - "Continue where you left off" — remember last opened topic.
- **Dashboard (replace placeholder):**
  - Overall progress % (completed published topics ÷ total published topics).
  - Progress per module.
  - "Continue learning" card → last opened topic.

## 5. Database (Supabase)
New migration `002_topics.sql`:

| Table | Key columns |
|---|---|
| `modules` | id, title, description, sort_order, is_published, created_at |
| `topics` | id, module_id, slug (unique), title, description, difficulty, est_minutes, sort_order, is_published, created_at, updated_at |
| `topic_blocks` | id, topic_id, type (`text` / `video` / `notes`), content (markdown or YouTube ID), sort_order |
| `user_topic_progress` | user_id, topic_id, completed_at, last_viewed_at — primary key (user_id, topic_id) |

**Security (RLS):**
- Users: read only **published** modules/topics/blocks; read/write only **their own** progress rows.
- Admins: full read/write on modules, topics, blocks; read everyone's progress (for future reports).

## 6. Technical notes
- New feature folders: `features/topics`, `features/admin/topics`, `layouts/main-layout`.
- Services: `TopicService`, `ProgressService` (signals, cached per session).
- Markdown rendering: `marked` + `DOMPurify` (safe HTML) + `highlight.js` for code.
- Shared components: `confirm-dialog`, `progress-bar`, `empty-state`, `skeleton-loader`, `youtube-player`.
- Fully responsive; content readable on phone without horizontal scroll.
- Offline: previously opened topics' text available offline via PWA cache (videos need internet).

## 7. Done when
- [ ] Admin can create a module, add topics, and add text/video/notes blocks, then publish.
- [ ] User sees only published content, can watch videos inline, mark topics complete.
- [ ] Dashboard shows correct overall % and per-module %.
- [ ] A user cannot read drafts or other users' progress (verified via RLS).
- [ ] Works and looks good on phone (installed PWA) and desktop.

## 8. Not in this phase (planned later)
- **Phase 3:** Interview questions per topic — user writes own answer, then reveals the reference answer; dedicated Interview Prep section.
- **Phase 4:** Tests — admin creates a test; users must pass it before other content unlocks (content gating), results for admin.
- **Phase 5:** Daily streak, activity history, admin view of each friend's progress, polish (notifications, profile page, light-mode toggle).

## 9. Questions for you
1. Is the **Module → Topic** two-level structure right, or do you want topics only (flat list)?
2. Should topics unlock **in order** (must complete previous one first), or all open freely (until Phase 4 tests lock them)?
3. Any topic content in mind already (to seed a first module for testing)?
4. Should the streak move into Phase 2 (it's small: "opened/completed a topic today"), or keep it in Phase 5?
