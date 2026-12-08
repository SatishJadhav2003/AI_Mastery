# Phase 4 — Tests & Content Locking

## Why this phase next
From the project brief: *"there will be a test I'll prepare at any point of time and they have to give that test — without that they will not be able to access other content."*
Phase 4 adds tests you create, and a **lock** that blocks learning content until each learner has taken (or passed) the active test.

## Decisions (agreed)
| # | Decision |
|---|---|
| 1 | Learners must **pass** the test to unlock content (attempting is not enough). |
| 2 | The lock blocks the **whole app** except Dashboard, the test itself, My tests and Log out. |
| 3 | **Short-answer** questions are included (Grok suggests a score, admin confirms). |
| 4 | **Unlimited attempts** — learners can retake until they pass; best score counts. |
| 5 | A test can be assigned to **all learners** or to **specific learners** only. |
| 6 | **New learners aren't locked by old tests.** "All learners" means everyone who had joined when the test was **published**; people who sign up later are only affected by tests published after they joined. (Admin can still add a later joiner by hand.) |
| 7 | **10-minute break** between retakes. |
| 8 | **Correct answers are shown only after the learner passes.** A failed attempt shows the score and which questions were wrong — not the right answers — so retakes can't just copy them. |

---

## 1. How it works (big picture)
1. You (admin) create a test — questions, time limit, pass mark.
2. You choose **who takes it**: **All learners** or **Specific learners** (pick names from a list).
3. You **publish** it and mark it **Required** (optionally with a start date/time).
4. From that moment, every *assigned* learner who hasn't passed sees a **"Test required"** screen instead of the app. Learners not assigned aren't affected.
5. They take the test → get their score → **pass** = content unlocks; **fail** = they can retake (unlimited) until they pass.
6. You see everyone's results.

## 2. Question types
| Type | Example | Graded by |
|---|---|---|
| **Single choice (MCQ)** | "Which model type is best for X?" (4 options, 1 correct) | Automatically |
| **Multiple select** | "Select all that reduce hallucinations" | Automatically (all-or-nothing, or partial marks — per question) |
| **True / False** | "Embeddings are always 1536-dimensional." | Automatically |
| **Short answer** | "Explain RAG in 3–4 lines." | **Grok AI** suggests a score → you can confirm or change it |

Each question: text (Markdown, code allowed), points (default 1), optional **explanation** shown after submission.

## 3. Test settings (admin)
- Title, description / instructions
- **Time limit** (e.g. 20 min) or untimed
- **Pass mark** (e.g. 60%)
- **Assign to:** `All learners` *(default — everyone who joined before the test was published)* or `Specific learners` — searchable multi-select of learners (name + email). You can add/remove learners after publishing, including people who joined later.
- **Unlock rule:** `must pass` *(default)* — `must attempt` kept as an option for low-stakes quizzes
- **Attempts allowed:** unlimited *(default)* — best score counts; **10-minute break** between attempts *(default, editable)* so learners revise before retrying
- **Shuffle** questions and options (on/off)
- **Show correct answers:** after the learner passes *(default)* / after test closes / never
- **Lock scope:** whole app *(default)*
- **Availability:** start date/time (optional), due date (optional)
- Status: draft → published → closed

## 4. Learner experience
- **Lock screen** (when a required test is pending): test title, instructions, number of questions, time limit, pass mark, "Start test" button. Dashboard, profile and logout still work.
- **Test player** (mobile-first):
  - One question per screen, big tap targets, progress bar, **countdown timer** (sticky)
  - Previous / Next, question grid to jump around, "flag for review"
  - **Autosaves** every answer (a refresh or lost connection doesn't lose progress; the timer keeps running on the server)
  - Auto-submit when time runs out; confirm dialog on manual submit ("3 questions unanswered")
- **Result screen:** score %, pass / fail, time taken; if failed, a **"Retake in 9:59"** countdown, then a **"Retake test"** button. Failed attempts show which questions were wrong but **not** the correct answers; per-question review with correct answers + explanations (if enabled); short answers show "pending review" until graded.
- **My tests** page: past tests and scores.
- Dashboard card: upcoming / pending required test.

## 5. Admin features
- **Tests** tab in Admin (next to Content / Questions / Reviews):
  - Create / edit / duplicate / delete tests; add, edit, reorder questions with a live preview.
  - **Assign:** All learners / Specific learners (learner picker with search; shows who's already passed).
  - Publish, mark required, close a test.
- **Results** per test:
  - Table of **assigned** learners: status (not started / in progress / failed / passed), best score, attempts, time taken.
  - Open an attempt → see each answer; **grade short answers** (AI suggestion pre-filled, you confirm).
  - Per-question stats: % correct — shows which concepts the group struggles with.
  - **Override:** let a specific learner retake, or manually unlock content for them.

## 6. Security & fairness
- **Correct answers never reach the browser** before submission — learners load questions *without* answers; grading runs in the database (`submit_test_attempt()` function), not in the app.
- **Server-side timer:** start time is stored in the database; late submissions are rejected / capped.
- Attempt limits enforced in the database.
- Learners can only see their own attempts; admin sees all.
- Learners only see tests **assigned to them**: all-learner tests published after they joined, or tests that list them.
- Correct answers and explanations are only returned by the database **after** the learner has a passing attempt (or the test is closed, if that option is chosen).
- The 10-minute retake break is enforced in `start_test_attempt()`, not just in the UI.
- The content lock is enforced in the app **and** in the database (RLS on topics/questions checks there's no pending required test), so it can't be bypassed through the API.

## 7. Database (Supabase)
New migration `007_tests.sql` (with explicit `GRANT`s):

| Table | Key columns |
|---|---|
| `tests` | id, title, description, time_limit_min, pass_percent, unlock_rule (`pass`/`attempt`), max_attempts (null = unlimited), retake_cooldown_min (default 10), audience (`all`/`selected`), published_at, shuffle, show_answers, starts_at, due_at, status, is_required, timestamps |
| `test_assignees` | test_id, user_id, assigned_by, assigned_at — used when audience = `selected` |
| `test_questions` | id, test_id, type (`single`/`multi`/`true_false`/`short`), question, options (jsonb: id + text), correct (jsonb — **admin only**), points, partial_credit, explanation, sort_order |
| `test_attempts` | id, test_id, user_id, started_at, submitted_at, deadline_at, score, max_score, percent, passed, status (`in_progress`/`submitted`/`graded`) |
| `test_answers` | attempt_id, question_id, answer (jsonb), is_correct, points_awarded, ai_score, ai_feedback, graded_by, graded_at |
| `test_unlock_overrides` | test_id, user_id, granted_by, created_at |

Functions: `is_assigned(test_id)`, `start_test_attempt(test_id)`, `save_test_answer(...)`, `submit_test_attempt(attempt_id)`, `learner_pending_required_test()`.
Edge Function (reuse Grok): `ai-grade-short-answer`.

## 8. Technical notes
- New folders: `features/tests` (lock screen, player, result, my tests), `features/admin/tests` (builder, results).
- `TestService`; a route guard `contentLockGuard` on Topics / Interview Prep that redirects to the lock screen.
- Shared components: `countdown-timer`, `question-navigator`, `option-list` (radio / checkbox), `score-ring` (reuse progress ring).
- Works offline-tolerant: answers queue locally and sync when back online (submit needs connection).

## 9. Done when
- [ ] Admin can build a test with all 4 question types, publish it and mark it required.
- [ ] Admin can assign a test to all learners or to specific learners; unassigned learners aren't locked.
- [ ] An assigned learner who hasn't passed cannot open Topics / Interview Prep (app and API both block).
- [ ] A failed learner can retake (unlimited, 10-minute break); content unlocks only after passing.
- [ ] A learner who signs up after an "All learners" test was published is not locked by it.
- [ ] Correct answers stay hidden until the learner passes (verified via the API).
- [ ] Learner takes the test on phone and desktop; timer, autosave and auto-submit work.
- [ ] Auto-graded score is correct; short answers get an AI suggestion and admin can confirm.
- [ ] Admin can override the lock for one learner.
- [ ] Correct answers can't be fetched by a learner before submitting (verified via the API).
- [ ] Admin results page shows per-learner and per-question stats.

## 10. Not in this phase (planned later)
- **Phase 5:** Daily streak, activity history, admin progress reports per friend, profile page, notifications (e.g. "New test published" email/push).

## 11. Open questions
None — all decisions are made. Ready to build.
