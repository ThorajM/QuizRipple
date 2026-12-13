# Testing

[SchoolSphere project guide](../README.md)

Run the following commands from the project root with Node.js 22.12 or later in the 22.x series. Install dependencies first with `npm ci` in both application folders.

```bash
npm --prefix backend test
npm --prefix frontend run lint
CI=true npm --prefix frontend test -- --runInBand
npm --prefix frontend run build
```

For a focused frontend test, pass its name to Jest. For example, run `npm --prefix frontend test -- --runInBand CertificatePage.test.jsx`. Frontend tests live beside their components. API tests live in `backend/test/`.

## Real-database regression tests

`npm test` runs unit tests and skips the database integration suite unless `MONGO_TEST_URI` is supplied. For the full backend suite, start MongoDB and run from the repository root:

```bash
MONGO_TEST_URI=mongodb://127.0.0.1:27017/schoolsphere_test npm --prefix backend test
```

The database name must end in `_test`. The suite creates uniquely named fixture schools/accounts, tests real API/database interactions and deletes only its fixture records afterward. It does not use or reset demo accounts.

Coverage includes academic reference validation, year-specific classes, capacities, history-preserving deletion guards, teaching assignments and revocation, complete attendance registers/corrections, paginated totals, scoped CSV export, homework publishing/submission/revision/grading, concurrent grading conflict protection, timetable period/teacher/room validation, academic-year collision boundaries, concurrent schedule edits, legacy schedule review, library stock/borrower boundaries, simultaneous last-copy issues and returns, fine calculation, interruption/recovery idempotence, paginated borrowing histories, tenant/class boundaries, private join codes, answer-key exclusion, teacher ownership, weighted scoring, invalid/duplicate answers, concurrent submission uniqueness, persistent timers/deadlines, announcement audiences, deactivation, school suspension, verified parent access and logout-token revocation. The intentional history-failure test logs its injected error while verifying recovery. This is not comprehensive ERP or browser test coverage.

Transport regressions cover concurrent capacity/duplicate-allocation protection, route validation and roster pagination. Certificate regressions cover supported placeholders, bounded expansion, frozen enrollment/text snapshots, duplicate/stale issuance, family/tenant boundaries, concurrent revocations, minimal public verification, suspended schools, pagination and legacy exclusion.

Assessment recovery regressions cover answer validation, student/class/tenant scope, concurrent stale-save rejection, lost-response retries, future-revision rejection, older attempts without draft fields, timer preservation and read-only expired drafts.

Finance regressions cover class/year/category/currency validation, frozen charges, discounts/full scholarships, school/family isolation, duplicate invoices, idempotent and concurrent receipts/refunds, overpayment/over-refund rejection, bank-reference uniqueness after voiding, history-preserving void/reissue, paginated currency totals, actual-date collection reports, academic deletion guards and legacy exclusion.

Examination regressions cover eight-format validation and private projections, inclusive numerical tolerance, all-or-nothing answers, unrounded passing, incomplete/manual grading, immutable publication, tenant/teacher/enrollment boundaries, persistent deadlines, revisioned draft retries/conflicts, saved-only automatic finalization, result-release timing, verified-parent privacy, weighted subject totals, academic history guards and legacy exclusion.

Notice regressions cover parent-only privacy, teacher publication limits, protected/oversized payload rejection, tenant isolation, concurrent idempotent personal reads, independent account state, paginated totals/unread counts, author/admin archive permissions, revision conflicts and history retention.

Account recovery regressions cover hidden persisted reset hashes, fresh-router recovery, expiry, concurrent/replayed consumption, send cooldowns, failed delivery cleanup, session-version revocation, authenticated/admin password edits and pending-link invalidation. Mail configuration tests make no external connections. UI regressions cover resend after cooldown, UTF-8 byte bounds, explicit password retry, renewed-session use, interrupted-request ambiguity and preventing authentication restoration after sign-out.

## Previous browser checks

Earlier browser testing with a temporary school covered administrator onboarding, account creation, school profile editing, parent verification, teacher publishing/assignment, student submission (75% weighted score), parent progress and sign-out. Mobile parent/landing pages were checked at 390px width. Temporary test records were removed afterward.

Academic/attendance browser checks additionally covered year activation, class/section creation, real enrollment, teacher assignment, audit display, teacher register saving/reloading, and student/parent attendance reports. The parent attendance page fits a 390px viewport. CSV response contents and the browser's generated download blob/link were verified; the integrated browser did not expose a file-download completion event. The development seed was run twice in an isolated test database to verify idempotence and relationships, then its fixture records were removed.

Learning browser checks covered teacher homework/material publishing, student reading/submission, teacher-requested revision, student resubmission, saved grading (17/20), and verified-parent marks/feedback/material visibility. The parent learning page fits a 390px viewport. Temporary browser schools, related records and revoked test sessions were removed; existing school data and browser authentication were preserved.

Timetable browser checks covered administrator creation, visible overlap rejection without overwriting the saved record, editing/reloading, teacher/student/verified-parent read-only views, and day deletion. Administrator fields and parent views fit a 390px viewport.

Library browser checks covered title creation/editing, student/teacher issues, real stock counts, catalogue/history switching, overdue filtering, return and a frozen calculated INR 7.50 fine. The exact temporary loan's dates were moved back to simulate elapsed days. Teacher/student/verified-parent histories were checked for isolation and read-only actions; administrator fields and parent views fit 390px. A frontend regression covers catalogue/history switching without a runtime error. Browser fixture schools/data/revoked sessions were removed and original authentication restored.

Transport browser checks covered vehicle/driver/stop creation, student allocation with an INR 1250.50 monthly configured charge, exhausted-seat display, route roster, blocked archival while occupied, driver edit, student/verified-parent read-only details, seat release and persisted archival after reload. Allocation editing also changed pickup/drop stops and the monthly charge to INR 990.25, preserving the occupied seat and changes after reload. Administrator stop/time controls and student/parent views fit 390px. Fixture data/revoked sessions were removed and original browser authentication restored. Database regressions additionally cover concurrent final-seat requests, cross-vehicle uniqueness, tenant boundaries, protected stops/currency/capacity, missing legacy revisions and 26-student roster pagination.

Certificate browser checks covered template creation/editing, issuance with slash/dot/hyphen numbering, immutable saved text after a template edit, literal HTML/Unicode text, student/verified-parent saved-copy access, logged-out public verification, revocation, disabled revoked-copy print action and unknown-code errors. Administrator inputs, parent views and private/public certificate pages fit 390px. The print button's invocation and print-media visibility were verified, but a completed saved PDF was not: the integrated browser does not support `Page.printToPDF`. Fixture school/data/revoked sessions were removed and original browser authentication restored.

Assessment recovery browser checks covered an answer saved to MongoDB, full-page refresh and restored choice, unchanged expiry, an intentionally interrupted save with blocked submission, successful retry and a persisted 75% weighted grade. A second fixture attempt was moved past expiry: its confirmed answer remained readable and both editing/submission were disabled. The attempt fits 390px. Exact fixture school/data/revoked sessions were removed and original browser authentication restored.

Finance browser checks covered category/plan creation, INR 1250.50 charges with a 50.25 reduction, cash/bank receipts, interrupted-response recovery across refresh without another payment, partial/full refunds, immutable charges after plan editing, category archival, zero-retained-funds voiding and corrected reissue. The bank reference on a voided invoice still rejected reuse. Students/verified parents had read-only statements and private receipt access; unauthenticated receipt access redirected to sign-in. Setup inputs, statements, reports and receipts fit 390px. Receipt print invocation and print-media visibility were verified, not a completed saved PDF. Exact fixture school/data/revoked sessions were removed and original browser authentication restored.

Examination browser checks covered manually building all eight formats, staff preview, saved draft editing, blocked unsaved publication, immutable publishing, student instructions/start, confirmed answer/review-marker recovery after refresh, unchanged deadlines, an interrupted save with locked submission and exact retry, matching/numerical responses, confirmed submission and teacher evaluation. Objective marks were 10; descriptive marking produced 16/18 (88.89%), grade B. Early result publication was rejected; after moving only exact fixture timings past the window, real UI publication released marks, feedback and weighted subject totals to the student and verified parent. Published marking was read-only. A second fixture proved the actual background worker, without recovery API calls, finalized only its saved answer for 2/5 and did not finalize twice on the next tick; unpublished scores remained hidden. Paper/result view switching was regression-tested after fixing a runtime crash. Editor/attempt/result/landing views fit 390px. Exact fixture school/data/revoked sessions were removed and original browser authentication restored.

Notice browser checks covered administrator publication of a parent-only notice through the real UI, student exclusion, parent access without a child link, literal HTML text, personal read confirmation surviving full-page reload, independent administrator unread state, confirmed archival, inbox removal and retained parent read/history state. Administrator forms and parent inbox/history fit 390px. Fixture school/accounts/notice/read/revoked session were removed; original browser authentication and viewport were restored.

Password recovery browser checks persisted an identity-checked temporary reset hash, restarted the real API, completed the reset form, rejected replay/the old password/the old session and signed in with the new password. School-administrator and unlinked-parent account forms changed passwords and renewed their own sessions while rejecting previous sessions; signing out revoked the renewed parent session. Both forms and the reset page fit 390px. This did not test real mailbox delivery. Exact fixture school/accounts/revoked sessions were removed and original browser authentication restored.

## Additional regression coverage

Role tests cover school boundaries, granting and revoking permissions during an active session, conflict handling and access history. A profile regression also prevents loading-state changes from triggering repeated statistics requests. A production-process smoke test uses an isolated disposable test database to verify platform port binding, database readiness, CORS and graceful SIGTERM shutdown. Entry/session tests cover incomplete login responses, role routing, workspace/child restoration, unavailable sections, stale child/search responses, transient outages, revoked/stale-session boundaries and sign-out interruption/retry/timeout. These checks cover the documented workflows, not the entire master specification.
