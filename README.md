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
MVP implementation includes account authentication, versioned curriculum, admin editing, premium entitlements, reward redemption, and supported GitHub verification. The React Starter Workshop has a complete static setup checker; advanced projects require additional functional checkers. Hosted payments and runtime verification are disabled by default. See the deployment checklist before public release. Never commit credentials, private test fixtures or student data. Public source visibility does not imply an open-source license.

## Run and understand the project
- [Local setup, Prisma Studio and Postman](docs/local-development.md)
- [Deployment and release checklist](docs/deployment.md)
- [Development notes](notes.txt)

## Project verification and administration
The catalog reports whether all phases have enabled checks. Use React Starter Workshop for the end-to-end verification flow. Projects marked practice-only can have incomplete checks. Task XP is separate from the one-time project reward. Existing awards count toward that project's credit limit without reducing an existing balance.

Administrators can use Students to find learners by name or username and revoke their active sessions. Revocation takes effect on the next authenticated API request. It does not delete accounts or change roles.
