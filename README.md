# BNB Learning

**Learn. Build. Level Up.**

A project-based developer learning platform by Board N Byte. Students work through guided projects, verify actual code, and earn XP and redeemable credits.

## Product scope
- Free MERN fundamentals and premium advanced projects (e-commerce, streaming, real-time chat).
- Versioned modules → projects → phases → tasks; guided task instructions.
- GitHub-linked verification with static checks and isolated runtime tests; no self-awarded completion.
- XP, levels, achievements, project badges, activity heatmap and streaks.
- Credits per completed eligible project: basic 1, intermediate 2, advanced or premium 5. Redeem for merchandise or subscription rewards.
- Editable developer profile, Free/Plus/Pro plans, and admin draft/preview/test/publish workflow.
- Future contextual BNB AI mentor.

## Development roadmap
1. Architecture and design system
2. Landing and authentication
3. Student dashboard and profile
4. Modules and catalog
5. Learning interface
6. Verification engine
7. XP, credits, streaks, rewards and unlocks
8. Admin CMS
9. Subscriptions
10. Testing and deployment

## Stack
React, TypeScript, Vite, shared CSS tokens, Express, PostgreSQL/Prisma, GitHub verification, PostgreSQL-backed job queue, and optional isolated Vercel Sandbox worker.

## Status
MVP implementation includes account authentication, versioned curriculum, admin editing, premium entitlements, reward redemption, and supported GitHub verification. Built-in labs check committed files, JavaScript function behavior and required interface structure. Hosted payments and runtime verification are disabled by default. See the deployment checklist before public release. Never commit credentials, private test fixtures or student data. Public source visibility does not imply an open-source license.

## Run and understand the project
- [Local setup, Prisma Studio and Postman](docs/local-development.md)
- [Deployment and release checklist](docs/deployment.md)
- [Development notes](notes.txt)

## Project verification and administration
The catalog reports whether all phases have enabled checks. Start with HTML & CSS Portfolio for five cumulative GitHub checks. Projects marked practice-only can have incomplete checks. Task XP is separate from the one-time project reward. Existing awards count toward that project's credit limit without reducing an existing balance.

Administrators can use Students to find learners by name or username and revoke their active sessions. Revocation takes effect on the next authenticated API request. It does not delete accounts or change roles.

## Activation checklist

Use the API service environment only. Never add secrets to Vite, the repo, chat or screenshots.

- Google Web OAuth redirect URI `https://bnb-learning.vercel.app/api/v1/auth/google/callback`. Configure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.
- GitHub OAuth App callback URL `https://bnb-learning.vercel.app/api/v1/auth/github/callback`. Configure GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET. Login requires a verified primary email. Existing users keep their original sign-in method.
- Configure RESEND_API_KEY and EMAIL_FROM with a verified sender. Confirmation and password reset links expire after 30 minutes. Existing accounts can request a new confirmation on the dashboard. Confirmation is optional for legacy password access.
- The API exposes provider availability at /api/v1/auth/options. WEB_ORIGIN must begin with the actual public web origin.
- One-time INR passes last 30 days. Plus defaults to 19900 paise and Pro to 39900 paise. Configure RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and a separate RAZORPAY_WEBHOOK_SECRET. Register payment_link.paid at https://bnb-learning-api-zwbe.onrender.com/api/v1/webhooks/razorpay. First test in an isolated non-production environment with a separate database, matching callback origin and test credentials. Set PAYMENTS_ENABLED=true for checkout. Production requires live credentials and PAYMENTS_ALLOW_LIVE=true. A browser redirect alone cannot grant a pass. Check refunds, support policies, commercial hosting eligibility and actual premium content before launch.
- A learner can download bnb-check.mjs from task help and run it from the Vite project root with Node 22. This diagnostic checks package folders and loopback HTTP only. The API never accepts a local pass as proof.

## Guided labs and idea credits

1. Start HTML & CSS Portfolio and generate the public proof. In a dedicated public repo, commit .bnb-verification, index.html and style.css at the root. Push the default branch and submit its repository URL and the 40-character SHA from `git rev-parse HEAD`.
2. Verify each phase in order. Each successful check adds 20 XP once. The fifth grants the project badge and one credit. HTML/CSS rules inspect source structure, not rendered appearance.
3. React labs use a committed Vite starter, named exports in src/logic.js evaluated in a bounded QuickJS WebAssembly context, then a JSX source check. Check the full UI and local server manually. No lab can attest to past activity on a learner's device. Configure GITHUB_VERIFIER_TOKEN on the server for higher GitHub request capacity.
4. In Earn credits, verified learners may have three pending ideas. Admin → Ideas handles approval or rejection. Approval issues 100 credits for a project or 50 for a feature once. Self-approval is blocked. Review originality before awarding.
5. The launch reward has five 30-day Plus passes at 200 credits each. Admin → Rewards controls price and remaining inventory. Repeated seeds preserve grants, stock and custom reward settings.

## Learner workspace

- Browse the project library in list or grid view. Open a project for its phase overview and verification requirements. My projects opens the enrolled version and resumes at the first unfinished task. The learning paths group the published labs and derive progress from verified project completions.
- Bookmarks, private notes, last visits, weekly goals and preferences belong to the signed-in account. Dashboard uses the last seven UTC days for task goals and the India calendar for daily check-ins.
- Profile visibility is off by default. Settings → Privacy enables a shareable `/u/username` page. Activity sharing has a separate switch. The public API lists completed projects and profile details, with no private notes, account contact fields, wallet, orders or session identifiers. To feature a completed project, select it under My profile.
- The BNB AI panel is a UI preview. It shows the current task and has a disabled composer. No AI service, prompt storage or inference is connected.
- Apply `20261223090000_learner_space` and release the matching API before publishing the web build. The migration changes the original 500-credit Plus offer to 200 when the plan, slug and duration match. It preserves remaining stock, previous redemptions and other prices. The web host must serve the SPA entry point for `/u/:username` and proxy `/api/v1` to the matching backend.

## Daily credits and notifications

Sign in and check in on Dashboard, Daily quiz or Earn credits to earn 1 credit. All three quiz answers must be correct to earn 5 more. You can retry. Both rewards reset at midnight in India. Only the server grades answers and awards credits. Concurrent requests share one database entry per learner, activity and day.

The yellow balance opens the Redeem store. The bell shows the latest 20 positive entries, including projects, approved ideas and refunds. It refreshes on local activity, focus, opening the bell and every minute while visible. Opening the list marks it read in this browser. The Redeem store includes the full balance, store, orders and the last 100 credit changes. XP & badges tracks learning progress.

## Importing a project

1. Open Admin dashboard → Import project JSON. Download the [sample file](apps/web/public/project-template.json).
2. Supply a unique lowercase project slug. An existing module slug reuses that module. A new module is created with the project. Choose BASIC, INTERMEDIATE or ADVANCED and FREE, PLUS or PRO. File limit is 255 KB. Use up to 25 phases, up to 25 tasks per phase and 100 tasks total.
3. Keep tasks in learning order. Supply title, instructions (10–12,000 characters), checker, eligible and xp (1–500 when eligible, otherwise 0). Give tasks stable lowercase keys with hyphens. Each phase unlocks after the previous phase is complete.
4. Choose the file to preview it without writing. Select Import as draft for review, or Import and publish when all checks pass. Duplicate slugs never replace existing projects.

The sample reuses the React counter checks. For another existing React lab use setup with GITHUB_REACT_SETUP, then LAB_CHECK keys prefixed by the lab slug in [the lab definitions](packages/contracts/src/labs.ts). For example, a Todo variant uses setup, todo-logic-1, todo-logic-2 and todo-interface. A portfolio variant uses portfolio-portfolio-1 through portfolio-portfolio-5. A single React setup project can use GITHUB_REACT_SETUP alone. VITE_RUNTIME requires an enabled isolated worker. For custom tasks with no matching verifier use NONE and keep the project as a draft until checks are implemented. Uploads cannot install executable checkers.

Administrators have testing access to Plus and Pro content through their current role. This leaves billing and subscription grants unchanged. Phase prerequisites and repository verification still apply.
