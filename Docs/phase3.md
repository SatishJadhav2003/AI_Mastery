# Phase 3 — Interview Questions, Interview Prep, Reviews & AI Feedback

## Why this phase next
Topics are live (Phase 2). The next most valuable thing for getting hired is **practising interview answers**.
Learners practise questions, can write their own answers, and get feedback from **you (admin)** and from **AI**.

## Decisions (agreed)
| # | Decision |
|---|---|
| 1 | Learners **can reveal the reference answer any time** — writing an answer first is encouraged, not required. |
| 2 | **Admin reviews** learners' written answers (feedback + rating). |
| 3 | Learners **cannot see each other's answers** — answers are private to the learner and admin. |
| 4 | **No CSV/JSON import** — questions are added one by one in the admin UI. |
| 5 | **AI feedback** on written answers is included in this phase. |

---

## 1. Interview questions per topic
Every topic gets an **Interview Questions** section at the bottom of the topic page.

Each question has:
- Question text
- **Reference answer** (Markdown — code, bullets, tables)
- Difficulty (Beginner / Intermediate / Advanced)
- Type: `concept` · `scenario` · `coding` · `system-design`
- Optional tags (e.g. `RAG`, `prompting`, `evaluation`)
- Optional note (e.g. "Common in product-company AI rounds")
- Published / draft

## 2. Answer flow (learner)
1. Read the question.
2. *(Optional)* **Write your own answer** — autosaves as a draft.
3. **Reveal answer** any time. If they wrote something, it's shown **side by side** with the reference (stacked on phone).
4. *(If they wrote an answer)* **Get AI feedback** and/or **Submit for review** (sends it to admin).
5. **Rate yourself:** 😕 Needs work · 🙂 Okay · 💪 Nailed it.
6. Can edit and re-attempt any time; latest answer, rating and feedback are kept.

Question status for a learner: *Not started* → *Viewed* (revealed without writing) → *Attempted* (wrote an answer) → *Reviewed* (admin reviewed).

## 3. AI feedback
After writing an answer, the learner taps **"Get AI feedback"**:

- AI compares the learner's answer with the question + reference answer and returns:
  - **Score** 0–10
  - **What you got right** (bullets)
  - **What's missing or wrong** (bullets)
  - **How to say it better in an interview** (a short improved version)
- Shown in a card under the answer; the latest feedback is saved with the answer.
- **Runs on the server** (Supabase Edge Function) — the AI API key is stored as a Supabase secret and **never** sent to the browser or committed to GitHub.
- **Daily limit per learner** (e.g. 20 requests/day) to control cost. Admin is unlimited.
- If AI is unavailable, the rest of the page still works and shows a friendly message.

## 4. Admin review
- **Review queue** (`/admin/reviews`): answers submitted for review, oldest first, filter by learner / topic / status.
- Open an answer → see question, reference answer, learner's answer and AI feedback (if any) → write **feedback** (Markdown) + give a **rating** (Needs work / Okay / Strong) → **Mark reviewed**.
- Learner sees the review under their answer and a **"New review"** badge (topic page, Interview Prep and dashboard).
- Admin can also browse **all answers for a question** (read-only) to spot common gaps.

## 5. Interview Prep section (`/interview`)
Enables the "Interview Prep" nav item.

- **Question bank** — every published question, filterable by module, topic, difficulty, type, tag and status (*Not started / Viewed / Attempted / Reviewed / Needs work / Nailed it*).
- **Search** by text.
- **Practice mode** — "Give me 10 questions" (random from chosen filters); one per screen with the same write → reveal → rate flow and a summary at the end.
- **Bookmarks** — star a question ("My list").
- **Stats strip:** attempted X / Y · nailed it % · awaiting review · new reviews.

## 6. Admin question management
- In the **topic editor**: an "Interview questions" panel — add / edit / delete / reorder / publish questions for that topic (Markdown editor with preview for the reference answer).
- **All questions** view (`/admin/questions`): every question with filters and a quick publish toggle.

## 7. Dashboard updates
- **Interview readiness** card — % of questions attempted, % rated "Nailed it", average AI score.
- **New reviews** from admin (unread count + list).
- **Questions to revisit** (rated *Needs work*).
- Admin dashboard: **answers awaiting review** count with a link to the queue.

## 8. Database (Supabase)
New migration `005_interview.sql` (with explicit `GRANT`s for `authenticated`, as learned in `004`):

| Table | Key columns | Who writes |
|---|---|---|
| `interview_questions` | id, topic_id, question, answer, difficulty, type, tags (text[]), note, sort_order, is_published, timestamps | Admin |
| `user_question_answers` | user_id, question_id, answer_text, self_rating, revealed_at, submitted_for_review_at, updated_at — PK (user_id, question_id) | Learner (own row only) |
| `answer_reviews` | user_id, question_id, reviewer_id, feedback, rating, reviewed_at, seen_at | Admin (learner can only set `seen_at`) |
| `answer_ai_feedback` | user_id, question_id, score, strengths, gaps, improved_answer, model, created_at | Edge Function only |
| `ai_feedback_usage` | user_id, day, count | Edge Function only |
| `user_question_bookmarks` | user_id, question_id, created_at | Learner (own) |

**Security (RLS):**
- Learners read **published** questions of **public** topics, and only **their own** answers, reviews, AI feedback and bookmarks.
- Admin reviews and AI feedback live in **separate tables**, so a learner can never edit their own review or score.
- Admins: manage questions; read all answers; write reviews.

## 9. Technical notes
- New folders: `features/interview` (bank, practice mode), `features/admin/questions`, `features/admin/reviews`.
- Shared components: `question-card`, `answer-compare`, `self-rating`, `ai-feedback-card`, `review-card`, `filter-bar`, `markdown-editor` (extracted from the block editor and reused).
- Services: `InterviewService` (questions, answers, bookmarks), `ReviewService`, `AiFeedbackService`; stats as computed signals.
- Edge Function `ai-answer-feedback` (TypeScript/Deno): checks the user's session, enforces the daily limit, calls the AI model with structured JSON output, saves the result.
- Autosave drafts (debounced ~1s) with local fallback if offline.
- Fully responsive; practice mode built for phone (one question per screen, big buttons). Works in light and dark themes.

## 10. Done when
- [ ] Admin can add, edit, reorder and publish questions inside a topic.
- [ ] Learner can reveal answers freely, write and save their own answer, and self-rate.
- [ ] Learner gets AI feedback (score + strengths + gaps + better answer); daily limit enforced; key never reaches the browser.
- [ ] Learner can submit for review; admin reviews from the queue; learner sees the review and a "new" badge.
- [ ] A learner cannot read another learner's answers, reviews or AI feedback (verified via the API).
- [ ] `/interview` question bank + practice mode work on phone and desktop.
- [ ] Dashboards show interview readiness and review counts.

## 11. Not in this phase (planned later)
- **Phase 4:** Tests — admin creates tests (MCQ + short answer), learners must pass to unlock content; results view for admin.
- **Phase 5:** Daily streak, activity history, admin progress reports per friend, profile page, notifications.

## 12. Questions for you (before building)
1. **AI provider:** Claude (Anthropic) is the default plan — OK, or do you prefer another provider you already have a key for?
2. **API key:** you'll need to create one and add it as a Supabase secret (I'll give exact steps). Fine?
3. **Daily AI limit per learner:** is 20/day OK?
4. Should AI feedback be **automatic** when a learner submits for review (so you see it while reviewing), or only on request?
