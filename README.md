# BNB Learning

### Learn. Build. Level Up.

A project-based developer learning platform by **Board N Byte**, designed to help developers build real-world projects, validate their skills, and earn rewards through practical learning.

[Live Platform](https://bnb-learning.vercel.app) · [Developer Portfolio](https://harshbarnawa.in)

![React](https://img.shields.io/badge/React-Frontend-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-Language-3178C6?logo=typescript&logoColor=white)
![Express](https://img.shields.io/badge/Express-Backend-000000?logo=express)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Database-4169E1?logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-ORM-2D3748?logo=prisma)
![Status](https://img.shields.io/badge/Status-Active_Development-16B98A)

---

## About

BNB Learning is built around a simple idea:

> The best way to learn software development is by building software.

Instead of relying entirely on tutorials, BNB Learning provides structured projects divided into phases and practical tasks.

Learners implement features, submit their code through GitHub, complete automated verification checks, and unlock new milestones while earning XP, badges, and redeemable credits.

## Core Features

### Project-Based Learning

- Structured learning paths and project library.
- Beginner, intermediate, and advanced projects.
- Versioned curriculum with phases and tasks.
- Guided implementation instructions.
- Progressive phase unlocking.
- Bookmarks, private notes, and weekly learning goals.

### Automated Code Verification

- GitHub repository integration.
- Commit-specific code submissions.
- Static source-code verification.
- JavaScript function execution using bounded QuickJS environments.
- Interface structure validation.
- Optional isolated runtime verification.
- Server-controlled completion and reward tracking.

### Gamification

- Experience points (XP) and levels.
- Project completion badges.
- Achievements and learning streaks.
- Developer activity heatmap.
- Daily check-ins and quizzes.
- Credit-based reward system.

### Developer Profile

- Customizable developer profiles.
- Verified project completion history.
- Featured completed projects.
- Shareable public profile at `/u/username`.
- Configurable profile and activity visibility.

### Administration

- Curriculum and project management.
- Draft, preview, test, and publish workflow.
- JSON-based project importing.
- Student and session management.
- Community idea moderation.
- Reward inventory management.
- Administrative access to premium content for testing.

## Technology Stack

| Technology | Purpose |
|---|---|
| React | Frontend interface |
| TypeScript | Type-safe application development |
| Vite | Frontend development and build tooling |
| Express.js | Backend REST API |
| PostgreSQL | Relational database |
| Prisma | Database ORM and migrations |
| Neon | Hosted PostgreSQL infrastructure |
| GitHub API | Repository and code verification |
| QuickJS | Bounded JavaScript evaluation |
| Razorpay | Payment integration |
| Resend | Transactional emails |
| Vercel | Frontend hosting |
| Render | Backend hosting |

## System Architecture

```mermaid
flowchart TD
    U[Developer / Student]
    W[React + TypeScript Frontend]
    A[Express REST API]
    P[Prisma ORM]
    D[(PostgreSQL / Neon)]
    Q[PostgreSQL-backed Job Queue]
    G[GitHub API]
    V[Verification Engine]
    S[Optional Isolated Runtime Worker]
    R[Razorpay]
    E[Resend]

    U --> W
    W --> A
    A --> P
    P --> D
    A --> Q
    Q --> V
    V --> G
    V -.-> S
    A --> R
    A --> E
```

## Learning Hierarchy

```text
Learning Module
└── Project
    ├── Phase 1
    │   ├── Task 1
    │   └── Task 2
    ├── Phase 2
    │   ├── Task 1
    │   └── Task 2
    └── Project Completion
        ├── XP
        ├── Badge
        └── Credits
```

## How It Works

1. Create an account on BNB Learning.
2. Explore the project library and select a project.
3. Follow the guided phases and implementation tasks.
4. Build and test the project locally.
5. Push the required code to GitHub.
6. Submit the repository URL and commit SHA.
7. Complete automated verification checks.
8. Unlock subsequent phases and earn rewards.
9. Showcase completed projects on your developer profile.

Project completion is determined by server-side verification rather than self-reported progress.

## Credits and Rewards

BNB Learning rewards verified learning activities with platform credits.

| Activity | Credits |
|---|---:|
| Daily check-in | 1 |
| Daily quiz | 5 |
| Basic project completion | 1 |
| Intermediate project completion | 2 |
| Advanced or premium project completion | 5 |
| Approved project idea | 100 |
| Approved feature idea | 50 |

Credits can be redeemed for eligible subscription passes and merchandise, subject to reward availability.

The launch reward offers a 30-day Plus pass for 200 credits, with limited inventory.

Daily rewards reset at midnight in India. Quiz answers are graded by the server, and database constraints prevent duplicate daily rewards.

## Subscription Plans

| Plan | Price | Duration |
|---|---:|---|
| Free | ₹0 | No expiry |
| Plus | ₹199 | 30 days |
| Pro | ₹399 | 30 days |

Plus and Pro are one-time access passes, not automatically renewing subscriptions.

Premium learning content includes advanced projects such as e-commerce applications, streaming platforms, and real-time communication systems.

Availability depends on published curriculum and enabled payment configuration.

## Local Development

### Prerequisites

- Node.js 22.16 or later within the Node.js 22 release line
- npm
- Git
- PostgreSQL database
- Required environment variables

Refer to the complete local development documentation for database configuration, dependency installation, migrations, and application startup.

- [Local development guide](docs/local-development.md)
- [Prisma Studio and Postman setup](docs/local-development.md)
- [Deployment and release checklist](docs/deployment.md)
- [Development notes](notes.txt)

Always use a separate development database when testing migrations, destructive operations, payments, or experimental features.

## Project Verification

The verification engine evaluates supported project requirements using committed GitHub source code.

### Example: HTML & CSS Portfolio

1. Enroll in the HTML & CSS Portfolio project.
2. Generate the required public verification proof.
3. Create a dedicated public GitHub repository.
4. Commit the following files at the repository root:

```text
.bnb-verification
index.html
style.css
```

5. Push the files to the default branch.
6. Obtain the commit SHA:

```bash
git rev-parse HEAD
```

7. Submit the repository URL and SHA.
8. Verify each phase in sequence.

Each successful eligible check grants 20 XP once. Completing the fifth portfolio phase awards the project badge and one credit.

HTML and CSS checks validate source structure rather than rendered visual appearance.

React labs use committed Vite starters, named exports from `src/logic.js`, bounded JavaScript evaluation, and JSX structure checks.

Learners should still test the complete interface and application behavior locally.

Practice-only projects may contain incomplete verification coverage.

## Administration and Project Importing

Administrators can create projects manually or import structured project definitions through JSON.

1. Open **Admin Dashboard → Import Project JSON**.
2. Download the [project template](apps/web/public/project-template.json).
3. Configure the project, module, phases, tasks, XP, and verification rules.
4. Preview the JSON without writing to the database.
5. Import as draft or publish after validation.

### Import Limits

| Property | Limit |
|---|---:|
| JSON file size | 255 KB |
| Phases per project | 25 |
| Tasks per phase | 25 |
| Total tasks | 100 |
| Eligible task XP | 1–500 |
| Task instruction length | 10–12,000 characters |

Project slugs must be unique and lowercase. Existing module slugs reuse their corresponding modules.

Supported difficulty levels:

- `BASIC`
- `INTERMEDIATE`
- `ADVANCED`

Supported access levels:

- `FREE`
- `PLUS`
- `PRO`

See the [lab definitions](packages/contracts/src/labs.ts) for supported verification keys.

Custom tasks without an implemented verifier should use `NONE` and remain in draft until verification is available.

JSON uploads cannot install executable verification code.

Administrators receive premium testing access through their role without modifying billing records or subscription grants.

## Community Ideas

Verified learners can submit project and feature suggestions.

- A maximum of three pending ideas per learner.
- Administrators review submitted ideas.
- Approved project ideas grant 100 credits.
- Approved feature ideas grant 50 credits.
- Rewards are issued only once.
- Self-approval is prohibited.

## Environment Configuration

Configure sensitive environment variables on the API service only.

| Integration | Variables |
|---|---|
| Google OAuth | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| GitHub OAuth | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` |
| Email service | `RESEND_API_KEY`, `EMAIL_FROM` |
| GitHub verification | `GITHUB_VERIFIER_TOKEN` |
| Razorpay | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` |
| Payment activation | `PAYMENTS_ENABLED`, `PAYMENTS_ALLOW_LIVE` |
| Web origin | `WEB_ORIGIN` |

### OAuth Callback URLs

```text
Google:
https://bnb-learning.vercel.app/api/v1/auth/google/callback

GitHub:
https://bnb-learning.vercel.app/api/v1/auth/github/callback
```

GitHub OAuth requires a verified primary email. Existing accounts retain their original sign-in method.

Provider availability is exposed through:

```text
/api/v1/auth/options
```

Email confirmation and password reset links expire after 30 minutes.

### Payment Webhook

```text
https://bnb-learning-api-zwbe.onrender.com/api/v1/webhooks/razorpay
```

Required webhook event:

```text
payment_link.paid
```

Test payments in an isolated environment before enabling production checkout.

Production checkout requires live credentials and explicit live payment activation. A successful browser redirect alone cannot grant subscription access.

## Development Roadmap

| Phase | Milestone |
|---|---|
| 01 | Architecture and design system |
| 02 | Landing page and authentication |
| 03 | Student dashboard and profile |
| 04 | Learning modules and project catalog |
| 05 | Interactive learner workspace |
| 06 | Automated verification engine |
| 07 | XP, credits, achievements, and rewards |
| 08 | Administrative content management |
| 09 | Subscription and payment integration |
| 10 | Testing, deployment, and optimization |

### Future Development

- Contextual BNB AI mentor.
- Expanded advanced project library.
- AI-assisted project planning.
- Improved verification coverage.
- Personalized learning recommendations.
- Enhanced developer analytics.

The BNB AI panel currently serves as a UI preview. AI inference, prompt storage, and live mentoring are not connected.

## Security and Privacy

- Server-side verification and reward allocation.
- Role-based administrative access.
- Account session revocation.
- Commit-specific GitHub verification.
- Isolated execution for supported verification workflows.
- Private learner notes and account information.
- Public profiles disabled by default.
- Separate control for public activity sharing.
- Server-side payment webhook validation.

Never commit:

- API keys or OAuth secrets.
- Database connection credentials.
- Payment credentials.
- Private test fixtures.
- Student information.
- Production environment files.

## Deployment

- **Frontend:** Vercel
- **Backend:** Render
- **Database:** Neon PostgreSQL

The frontend and backend must use compatible releases.

Apply the required Prisma migrations before releasing dependent application features, including the `20261223090000_learner_space` migration for the learner workspace.

The web host must support SPA routing for public developer profiles and proxy `/api/v1` requests to the matching backend.

Review the [deployment checklist](docs/deployment.md) before production releases.

## Project Status

BNB Learning is under active development.

The MVP includes authentication, versioned curriculum, learner profiles, project verification, gamification, reward redemption, administrative tools, and premium entitlements.

Hosted payment processing and optional runtime verification depend on the deployment environment and activation settings.

## License

This repository is publicly visible for development transparency.

Public source visibility does not constitute an open-source license or grant unrestricted permission to redistribute the software.

## Developer

**Harsh Barnawa**  
Founder & Developer, Board N Byte

- [Portfolio](https://harshbarnawa.in)
- [BNB Learning](https://bnb-learning.vercel.app)

---

**Built for developers who learn by building.**

© Board N Byte. All rights reserved.