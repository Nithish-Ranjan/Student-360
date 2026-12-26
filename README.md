# STUDENT 360 — Phase 1 & Phase 2

Intelligent, voice-first student development ecosystem built with **Next.js App Router**, **React**, **TypeScript**, **Tailwind CSS**, **Supabase Cloud** (Auth, PostgreSQL, Storage, RLS), and **Google Gemini API**.

---

## Implemented Modules

### Phase 1 (Preserved)
- **Authentication & Security:** Email/password signup, login, email verification (`/auth/callback`), password recovery/reset, Supabase Auth middleware guards, and strict Row Level Security (RLS).
- **Student Onboarding & Profile:** 4-step persisted onboarding wizard, profile editor with verified Supabase saves, academic timeline integrity checks, and completion percentage tracking.
- **Dashboard & Settings:** Real profile summary, profile readiness, recent tasks/deadlines, security overview, and JARVIS voice status readout.
- **JARVIS Voice Assistant:** Voice-first ambient orb (no chatbox, no text input, no chat history) with deterministic British/Indian male voice selection, locked `voiceURI` consistency, confirmation gates before mutating actions, and honest error handling.

### Phase 2 (Student Growth Ecosystem)
1. **Resume & Career (`/modules/resume-career`)**
   - Multi-version structured Resume Builder (11 sections) with auto-save to Supabase.
   - 3 print/PDF-ready templates (`Classic Editorial`, `Modern Minimal`, `Compact Technical`) with `@media print` vector PDF export.
   - **AI Resume Analyzer (Gemini):** Honest evaluation of clarity, structure, completeness, and relevance strictly grounded in the saved resume.
   - **Job Description Matcher:** Paste or upload (`.txt`/`.md`) a job description for an explainable match score, matching/missing skills, and recommendations.
   - **Skill Gap Analysis:** Compares a target role against verified profile skills and resume, recommending real catalog resources and practical projects.
2. **Learning Hub (`/modules/learning`)**
   - Seeded catalog of 16 real, verified external resources (explicitly labeled as external).
   - Custom external resource bookmarks, career roadmaps (`learning_paths`), active plan progress tracking (`planned` / `in_progress` / `completed` + %), learning goals, and completion history.
   - Gemini-powered personalized next-step recommendations mapped strictly to verified catalog URLs.
3. **Projects & Portfolio (`/modules/projects` & `/portfolio/[slug]`)**
   - Full CRUD project management with tech stacks, categories, dates, contributions, outcomes, and private Supabase Storage file attachments (`project-assets` bucket with signed URLs).
   - **GitHub OAuth Integration:** Secure CSRF-signed OAuth flow with minimal scopes (`read:user public_repo` by default, optional `repo` for private repos), AES-256-GCM encrypted token storage in a server-only table (`github_oauth_tokens` with zero client RLS policies), real repository listing, and Gemini analysis grounded in actual metadata/languages/README.
   - **Public Portfolio Builder:** Granular privacy toggles for email, phone, college, course, skills, interests, career goals, achievements, and projects, served through the `SECURITY DEFINER` RPC `get_public_portfolio(slug)`.
4. **Productivity (`/modules/productivity`)**
   - Extended task management with priority, category, due dates, deadline flagging, filtering, sorting, and overdue highlighting.
   - Daily and 7-day schedules with overlap and duplicate prevention.
   - Live focus timer (`start`, `pause`, `resume`, `finish & save`, `reset`) recording actual elapsed seconds while the browser tab remains active.
5. **JARVIS Phase 2 Voice Actions & Hybrid AI Architecture**
   - Navigation across all Phase 2 modules, resume upload/creation/analysis, skill gap analysis, learning progress/recommendations/additions, project creation, GitHub repo listing & analysis, portfolio updates (confirmation-gated), pending tasks, upcoming deadlines, live focus session start, and productivity progress.
   - **Central AI Orchestrator (`src/lib/ai/orchestrator.ts`):** Single shared `GEMINI_API_KEY` powering two logical services — `JARVIS_AI` (high priority, reserved concurrency slot) and `STUDENT_AI` (background priority) — with a **per-server-instance in-memory** sliding-window RPM limiter (default `10` RPM; not globally enforced across multi-instance serverless deployments), in-flight deduplication, zero retries on hard quota exhaustion (`QUOTA_EXHAUSTED`), at most 1 retry on transient `429` bursts, bounded exponential backoff + jitter on `503`/`500`, circuit breaker, and key/PII-free telemetry (`GET /api/ai/status`).
   - **Local-First Processing (`src/lib/jarvis/fast-path.ts`, `src/lib/ai/local-nlp.ts`):** Deterministic zero-token execution for known JARVIS commands (with wake-phrase & polite-filler normalization), PDF/DOCX text extraction, multi-line local resume parsing preserving unrecognized sections, completeness audits, explainable weighted JD/resume matching (skill coverage, experience relevance, and keyword-only qualification evidence), grounded skill-gap calculations (no silent generic role fallback), and portfolio sync (`technical_skills` + all resume sections). Gemini is called only when nuanced understanding or qualitative guidance is needed, and core workflows keep working honestly when Gemini is unavailable.
   - **Browser Voice Capability Note:** Automatic `"Hey JARVIS"` wake-word listening uses browser `SpeechRecognition` (supported in Chromium-based browsers such as Chrome and Edge) while the authenticated tab is active and visible. It cannot run when the browser is closed, suspended, or the tab is hidden; automatic recovery is capped to avoid endless retry loops.

---

## Setup Instructions

1. Copy `.env.example` to `.env.local` and fill in your real keys (never commit `.env.local`).
2. Run **all four** migrations in Supabase Cloud → **SQL Editor**, in order:
   1. `supabase/migrations/0001_initial_schema.sql`
   2. `supabase/migrations/0002_storage_avatars.sql`
   3. `supabase/migrations/0003_phase2_growth_ecosystem.sql`
   4. `supabase/migrations/0004_phase2_storage_projects.sql`
   5. `supabase/migrations/0005_phase2_refinement_resumes.sql` (private PDF/DOCX resume document storage)
   6. `supabase/migrations/0006_phase2_refinement_complete.sql` (resume hash dedup, enhanced analyzer columns + `input_hash` caching, portfolio section ordering & resume sync RPC)
   7. `supabase/migrations/0007_phase3_opportunities_higher_ed.sql` (Scholarships, Opportunities, Research & Innovation, and final-year RLS-gated Higher Education)
   8. `supabase/migrations/0008_phase3_final_review_corrections.sql` (Academic verification trigger & `is_final_year_student` verification check, `record_kind`/`verification_status` provenance, evergreen portal URLs)
   9. `supabase/migrations/0009_phase3_verification_hardening.sql` (Privacy-safe `is_final_year_student` blocking cross-user UUID queries, `academic_verification_reference`, immutable `academic_verification_audit_log`, auto-revoke audit logging)
   10. `supabase/migrations/0010_project_publication_workflow.sql` (Project publication lifecycle `draft`→`published`, default `show_in_portfolio = false`, RPC enforcement, research sharing attribution)
   - Optional SQL security test suite (rolls back cleanly): `supabase/tests/0009_verification_security_checks.sql`
3. Add `http://localhost:3000/auth/callback` (and your production Vercel URL) under **Supabase Auth → URL Configuration → Redirect URLs**.
4. *(Optional, for GitHub OAuth)* Create a GitHub OAuth App with callback URL `http://localhost:3000/api/github/callback` and set `SUPABASE_SERVICE_ROLE_KEY`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and `GITHUB_TOKEN_ENCRYPTION_KEY` in `.env.local`.
5. Run:
   ```bash
   npm install
   npm run typecheck
   npm run lint
   npm test
   npm run build
   npm start
   ```

---

## Phase 3 (Opportunities & Higher Education Ecosystem)
1. **Scholarships & Government Schemes (`/modules/scholarships`)**
   - Official government and foundation portal references (zero fabricated deadlines or award amounts), student-added schemes, deterministic eligibility engine (`eligible`, `potentially_eligible`, `not_eligible`, `unknown`), and application tracker with document checklists & notes.
2. **Opportunities (`/modules/opportunities`)**
   - Unified internships, jobs, hackathons, fellowships, competitions, student programmes, and industry challenges with transparent skill-overlap scoring (combining profile + resume skills) and multi-stage application tracker.
3. **Research & Innovation (`/modules/research`)**
   - Live scholarly discovery via **OpenAlex**, **Crossref**, and **arXiv** public APIs (zero API keys required, zero fabricated papers/DOIs/citations), reading list, collections, literature notes, research ideas, and clearly labeled AI-generated abstract explanations via the shared `STUDENT_AI` orchestrator.
4. **Higher Education (`/modules/higher-education`)**
   - Strict final-year **and trusted verification** gate enforced across **Server Component**, **API routes (`HTTP 403`)**, **PostgreSQL RLS (`public.is_final_year_student(auth.uid())`)**, **PostgreSQL `BEFORE UPDATE` trigger** blocking client edits to verification fields, and **JARVIS actions**.
   - Self-reported final-year values never auto-verify themselves; students submit a `pending` request via `POST /api/profile/request-verification`. Trusted external verifiers (institutional SSO, DigiLocker, or registrar webhook) call `POST /api/verification/institutional-callback` signed with HMAC-SHA256 (`X-Verification-Signature` + `X-Verification-Timestamp` ±5 min) using `INSTITUTIONAL_VERIFICATION_WEBHOOK_SECRET`. Mismatched identity/timeline fields automatically produce `requires_correction`; every decision & timeline-change revocation is logged in `public.academic_verification_audit_log`.
   - Entrance examination portals, study-abroad directories, connected PG scholarship links, and application/exam timeline tracking.

## Security Architecture
- All API routes enforce server-side session verification via `requireAuthenticatedUser()`.
- Every Phase 2 table enables and forces PostgreSQL Row Level Security scoped to `auth.uid() = user_id`.
- `public.github_oauth_tokens` has **zero client RLS policies** and is accessed exclusively by the server-only service-role client using AES-256-GCM encryption.
- Public portfolios call `public.get_public_portfolio(slug)` and expose only explicitly approved fields when `is_public = true`.
- Gemini API keys and OAuth secrets never enter client bundles; `GET /api/ai/status` requires authentication and exposes only aggregate counts/health state (no keys, prompts, or resume content).
- JARVIS never generates or executes SQL, JavaScript, or shell commands.
