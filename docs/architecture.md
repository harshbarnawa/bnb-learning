# Architecture and invariants

The web application calls the versioned Express API; PostgreSQL is the authoritative store. Redis is reserved for verification job delivery, not permanent reward state.

- Published curriculum versions are immutable. Enrollment pins a version; new users see the latest published version. Admin must validate all required tasks before publishing.
- A task passes only from trusted verification evidence tied to a repository commit and rule version. Runtime checks execute outside the API in isolated, resource-limited workers; no real credentials or hidden tests are stored in this public repository.
- Grant credits and XP in a transaction using a unique user/source identifier. Retries must not duplicate awards. Redemption debits and stock reservations must be atomic.
- Entitlements are checked server-side, not by visual locks. Basic/free projects remain available; advanced premium access requires the configured plan.
- Streaks and heatmaps count verified learning activity by calendar date in a declared user timezone.
- Store public profile display separately from private authentication and billing information. Admin permissions are enforced at API boundaries.
- AI guidance is a future optional feature and cannot award completion.

This document defines invariants, not completed features.
