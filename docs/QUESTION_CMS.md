# Tech Epitome — Centralised Question CMS

Architecture, access control, Campus exam bridge, import/export formats, and rollout notes for the Centralised Question CMS.

## 1. Existing Architecture Audit Summary

| Existing asset | Role | How the Question CMS integrates |
| --- | --- | --- |
| `Problem` / `TestCase` / `Hint` / `Solution` | 150 seeded coding problems with `tsvector` + trigram search | Kept intact; `CmsQuestion.linkedProblemId` optionally bridges coding rows |
| `AptitudeQuestion` | 40 seeded aptitude questions in 5 topics | Kept intact; `/admin/aptitude` continues working |
| `QuestionBank` / `BankQuestion` | College-private staff banks (RLS-protected) | Kept intact; faculty can snapshot published Campus CMS questions into a college bank via `POST /api/cms/questions/[id]/copy-to-bank` |
| `Assessment` / `AssessmentVersion` / `AssessmentAnswerKey` | Frozen append-only exam papers with separate answer-key table | Kept intact; editing a CMS question never alters historical exam versions or scores |
| `ChapterRevision` / `/admin/courses` | Course authoring CMS | Reuses admin shell, `requireAdmin`/`requireAdminOrThrow`, and `AuditLog` patterns |
| `getUserEntitlements` | Single server-side Free vs Paid source of truth | Enforced on every `LEARN_PAID` read (`canAccessCmsQuestion`) |

## 2. Database Models & RLS

Additive migration: `prisma/migrations/20261230100000_question_cms/migration.sql`.
Every table has `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;` and `REVOKE ALL FROM anon, authenticated;`:

- `cms_subjects` — Top-level subjects (`Programming`, `DSA`, `Aptitude`, `Database Systems`, extensible via `/admin/questions/taxonomy`).
- `cms_topics` — Hierarchical Topic → Subtopic tree (`parentId` nullable, safe deactivation via `active`).
- `cms_questions` — Question identity, human-readable `code`, `slug`, `type` (`13` extensible formats including `MCQ_SINGLE`, `MCQ_MULTI`, `CODING`, `APTITUDE`, `TRUE_FALSE`, `FILL_BLANK`, `MATCH_FOLLOWING`, `SHORT_ANSWER`, `LONG_ANSWER`, `SQL`, `OUTPUT_PREDICTION`, `CODE_DEBUGGING`, `SCENARIO`), `difficulty`, `status`, explicit `destinations[]`, optional `institutionId`, marks, negative marking, `currentVersion`, `publishedVersion`, `completenessScore`.
- `cms_question_versions` — Immutable content snapshots storing `payload` and server-only `answerKey` separately from learner projections.
- `cms_question_test_cases` — Separate versioned table so `isHidden = true` cases are never selected in public/student queries.
- `cms_question_collections` & `cms_collection_items` — Reusable manual or dynamic filter-based collections (zero duplication).
- `cms_import_jobs` — Full audit history of CSV/JSON bulk imports with created/duplicate/failed counts, warnings, and errors.

## 3. Centralized Access Control (`src/lib/cms/questions.ts`)

| Destination | Who can view (when `status = PUBLISHED`) |
| --- | --- |
| `LEARN_FREE` | Anonymous or signed-in learner |
| `LEARN_PAID` | Authenticated user with active server-verified `entitlement.isPaid === true` (respects expiry, cancellation, grace period) |
| `CAMPUS_GLOBAL` | Platform admin or user with an `ACTIVE` membership in any active institution |
| `CAMPUS_INSTITUTION` | Platform admin or user with an `ACTIVE` membership in **that exact** `institutionId` |
| `PRIVATE_DRAFT` | Author or platform admin only |

`getSafeCmsQuestionForViewer()` structurally omits `answerKey`, `explanation`, and all `isHidden: true` test cases.

## 4. API Endpoints

- `GET /api/cms/questions` — Published Learn Free / Paid list (paid bodies never leaked; locked metadata only). Pass `?scope=admin` (admin-only) for management listing.
- `POST /api/cms/questions` — Admin-only create question (`v1` draft).
- `GET /api/cms/questions/[id]` — Strict access-checked public/learner question payload (no `answerKey`, no hidden tests).
- `PATCH /api/cms/questions/[id]` — Admin-only save immutable new version (`v(n+1)`).
- `POST /api/cms/questions/[id]/copy-to-bank` — College staff snapshots a published `CAMPUS_GLOBAL` or own `CAMPUS_INSTITUTION` version into their college `QuestionBank`.
- `GET /api/cms/templates/csv` & `GET /api/cms/templates/json` — Admin-only downloadable import templates.
- `GET /api/cms/export` — Admin-only JSON export.

## 5. Admin UI Routes

- `/admin/questions` — Live DB overview metrics, search/filter/sort/paginate table, bulk publish/archive/draft.
- `/admin/questions/new` — Progressive-disclosure Question Builder (MCQ, Coding incl. Rust, Aptitude, True/False, SQL, etc.).
- `/admin/questions/[id]` — Versioned editor, lifecycle controls (`DRAFT` → `IN_REVIEW` → `APPROVED`/`REJECTED` → `PUBLISHED` → `ARCHIVED` → restore), immutable version history.
- `/admin/questions/collections` — Manual and dynamic reusable collections.
- `/admin/questions/taxonomy` — Subject → Topic → Subtopic management with safe deactivation.
- `/admin/questions/imports` — CSV / JSON bulk import with downloadable templates, duplicate detection, error reports, and history (imported rows always land as `DRAFT`).
- `/questions` & `/questions/[slug]` — Learn Free / Paid-gated consumer surface.
