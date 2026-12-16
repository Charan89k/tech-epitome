<div align="center">

<img src="docs/screenshots/landing.png" alt="Tech Epitome landing page" width="820">

# Tech Epitome

### Master Technology. Build with Confidence.

A free platform for learning software engineering, with a separate workspace
for colleges: courses, coding practice, a live code visualizer, exams and
placement preparation.

**[tech-epitome.cloude5.tech](https://tech-epitome.cloude5.tech)** ·
[What's inside](#whats-inside) · [Run it locally](#run-it-locally) ·
[Deploy](#deploy) · [Docs](#documentation)

No subscriptions, no premium tier, no paywall.

</div>

---

## Two products, one account

| | **Learn** | **Campus** |
|---|---|---|
| For | Anyone | Students, faculty and placement staff of a college |
| Access | Sign up, or browse without an account | Invitation, roster import or a verified college email domain |
| Sign in at | `/login` | `/campus/login/student` and `/campus/login/teacher` |
| Focus | Self-paced learning and practice | Classes, exams, mock interviews and placement |

Each has its own navigation and look. A college's data is kept apart from every
other college's by the application and by row-level security in PostgreSQL. A
student's own notes, highlights and tutor conversations stay private from their
college.

---

## What's inside

### Learn

- **Courses.** Three tracks (DSA, System Design and Low-Level Design, 77
  chapters), plus original courses in programming, databases and core
  algorithms. Lessons mix prose, code, diagrams, stepped visualizations and
  quizzes. Enrol to keep a course on your dashboard; reading needs no account.
- **Library.** Search inside lessons, filter by subject, level, length and your
  own progress, with every filter kept in the URL.
- **Problems.** 150 original problems grouped by the pattern they teach, with
  progressive hints, worst-to-best solutions and a Monaco editor for Python,
  JavaScript, Java and C++. A daily challenge and admin-run contests use the
  same catalogue.
- **Live visualizer.** Run your own Python or JavaScript in the browser and
  watch it step by step: arrays with pointers, linked lists rewiring, maps
  filling, the call stack. Seventeen guided algorithm walkthroughs sit beside
  it.
- **Practice beyond code.** An in-browser SQL playground, aptitude sets with
  explanations, and system design and class design exercises whose reference
  answer stays hidden until you submit.
- **AI tutor.** Reads the lesson or your code and failing test, and works you
  toward the answer one hint at a time instead of handing it over.
- **Your library and progress.** Notes, highlights, bookmarks, spaced revision,
  streaks, a year activity calendar, and fourteen achievements earned from your
  own activity, with a public link you can share on LinkedIn.
- **Community.** Discussions and Q&A with reporting, appeals, blocking and a
  moderation queue.

### Campus

- **Membership.** Invitations, CSV roster import and verified email domains,
  with student, faculty, college admin and placement officer roles.
- **Classes.** Assign courses, lessons and problems from Learn, and see
  progress from the work itself.
- **Exams.** Question banks with multiple choice and coding questions.
  Scheduling, time limits, attempts, late windows, optional negative marking
  and per-attempt shuffling. The paper freezes on publish, answers autosave,
  the server owns the clock, and every grade change is audited.
- **Mock interviews.** Text interviews for DSA, behavioural, system design and
  low-level design, with feedback quoted from your own transcript and no single
  score.
- **Placement.** Drives, eligibility rules, applications, offers, recruiter
  records, reports and CSV export.
- **Analytics and audit.** Participation and scores by class, and an
  append-only audit log for each college.

The full list, with what is live, what needs configuration and what is planned,
is in [docs/PRODUCTS.md](docs/PRODUCTS.md).

### What needs a service before it works

| Feature | Needs |
|---|---|
| Run and Submit, contest scoring, coding exam grading | An isolated execution worker on its own host, or Judge0. See [docs/EXECUTION.md](docs/EXECUTION.md) |
| AI tutor, mock interviews | An AI provider key (Anthropic) or a local Ollama model |
| Invitations, password reset, reminders by email | An email provider (Resend) |
| Google and GitHub sign-in | OAuth credentials |

Without these the features say plainly that they are switched off. Learner code
is never run on the web server.

---

## Screenshots

Captured from the running app in December 2026. The animated demo below is from
October and predates the current Learn design.

<table>
<tr>
<td><img src="docs/screenshots/problem-workspace.png" alt="A problem statement beside the code editor and test results"></td>
<td><img src="docs/screenshots/live-visualizer.png" alt="The live visualizer stepping through an array"></td>
</tr>
<tr>
<td align="center"><sub>Problem workspace</sub></td>
<td align="center"><sub>Live visualizer</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/learning-chapter.png" alt="A chapter with its table of contents"></td>
<td><img src="docs/screenshots/interview-room.png" alt="A mock interview with its stage stepper"></td>
</tr>
<tr>
<td align="center"><sub>Chapter reader</sub></td>
<td align="center"><sub>Mock interview (Campus)</sub></td>
</tr>
</table>

![The live visualizer replaying a solution step by step](docs/screenshots/demo.gif)

▶️ [Watch the walkthrough (MP4)](docs/videos/tech-epitome-demo.mp4)

---

## Tech stack

| Layer | Technology |
|---|---|
| App | Next.js 16 (App Router), React 19, TypeScript (strict) |
| UI | Tailwind CSS 4, shadcn/ui, Radix, Monaco |
| Data | PostgreSQL with Prisma 7 and row-level security |
| Auth | Auth.js v5, argon2id passwords, optional Google and GitHub |
| Code execution | A separate Docker worker, or Judge0 |
| In-browser runtimes | Pyodide and an instrumented JavaScript runner for the visualizer, PGlite for SQL |
| AI and email | Provider adapters: Anthropic or Ollama; Resend |
| Tests | Vitest against real PostgreSQL, Playwright on desktop and mobile |

Pages never query the database directly: services own the published-content
filters, ownership checks and tenant scope. More in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and
[docs/ENGINEERING.md](docs/ENGINEERING.md).

---

## Run it locally

You need Node.js 20.9 or later, and Docker for PostgreSQL. Without Docker,
`npx prisma dev` starts a local database instead.

```bash
git clone https://github.com/Charan89k/tech-epitome.git
cd tech-epitome
npm install
cp .env.example .env
npx auth secret          # writes AUTH_SECRET into .env
npm run setup            # starts PostgreSQL, migrates and seeds
npm run dev
```

Open <http://localhost:3000> and sign in with a seeded account. These exist only
outside production and must never be used on a real deployment.

| Account | Email | Password |
|---|---|---|
| Admin | `admin@techepitome.local` | `epitome-admin-dev` |
| Learner | `demo@techepitome.local` | `epitome-demo-dev` |

The original courses are published by a separate step:
`npm run courses:author`.

| Command | Does |
|---|---|
| `npm run verify` | Type check, lint and the Vitest suite |
| `npm run test:e2e` | Playwright browser tests, desktop and mobile |
| `npm run worker` | The code execution worker, for its own host |
| `npm run db:studio` | Browse the database |

Every environment variable is described in [.env.example](.env.example) and
checked at start-up by `src/lib/env.ts`. Only `DATABASE_URL`, `AUTH_SECRET` and
`NEXT_PUBLIC_APP_URL` are required.

---

## Deploy

Production runs as a self-hosted Docker Compose stack: the app and its own
PostgreSQL, on an internal network, behind an existing reverse proxy. The files
are in [deploy/](deploy/):

- `Dockerfile` builds a non-root app image and a separate migration image.
- `compose.yml` runs them with a read-only file system, dropped capabilities
  and resource limits.
- `release.sh` backs up the database, migrates, starts the new version and
  rolls back automatically if it is not healthy.
- `backup.sh` writes GPG-encrypted backups, and `restore-verify.sh` proves one
  restores in an isolated container.

Pushing a `v*` tag builds and publishes the images. The deploy job runs in
GitHub's `production` environment, which should be set to require a reviewer's
approval.

Before going live: apply migrations with the migration image, never run the
full seed against production, and set up the execution worker, AI and email
providers you want switched on.

---

## Testing

CI runs on every push and pull request: lint, type check, the full Vitest suite
against a migrated and seeded PostgreSQL, a production build, and both container
images. Browser tests run locally with `npm run test:e2e`.

The tests concentrate on what would be a security or data problem if wrong:
authorization on every per-user resource, isolation between colleges, answer
keys and reference solutions staying hidden, exam timing held by the server,
and the free-platform guarantee.

---

## Known limitations

- **Code does not run until a worker is set up.** Production refuses to run
  learner code on the web server.
- **The visualizer traces Python and JavaScript only.** Java and C++ are judged
  normally but not replayed step by step.
- **Exams enforce timing, attempts and answer secrecy, not honesty.** There is
  no proctoring or plagiarism detection.
- **Interview feedback is written by a language model** and labelled as such.
  It is not an assessment and guarantees nothing about hiring.
- **Large college operations run in the request.** Roster imports and exports
  have no job queue yet.
- **Not built yet:** voice interviews, interview scheduling, offer letters,
  recruiter logins, a resume builder, and courses beyond the current ones.

---

## Documentation

| Document | Covers |
|---|---|
| [PRODUCT_VISION.md](PRODUCT_VISION.md) | Where the product is going |
| [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) | What is verified, and how |
| [docs/PRODUCTS.md](docs/PRODUCTS.md) | Every feature and its status |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | A short map of the code |
| [docs/ENGINEERING.md](docs/ENGINEERING.md) | Authorization, interviews, execution and security in depth |
| [docs/TENANCY.md](docs/TENANCY.md) | College isolation and row-level security |
| [docs/CAMPUS.md](docs/CAMPUS.md) | Classes and exams |
| [docs/EXECUTION.md](docs/EXECUTION.md) | The code execution threat model |

---

## Content and originality

Every problem, lesson, explanation and question here was written for Tech
Epitome, or is used under a licence recorded beside it. Nothing is copied from
other learning platforms. Preparation tracks describe the shapes interview loops
take and name no employer.

<div align="center">

**Tech Epitome** · Master Technology. Build with Confidence.

</div>
