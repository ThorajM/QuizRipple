# Current limitations

[SchoolSphere project guide](../README.md)

- Scheduled eight-format examinations work, but document conversion, proctoring, ranking policies, approved and archived term reports and post-publication mark corrections are not implemented. Legacy examination APIs are retired; old records need explicit review/recreation.
- The parent portal supports school notices/read history, verified linked children, published examination results, assessment progress, attendance, weekly timetables, library history, current transport, certificates, fee statements/receipts and text learning work, and printable reports. Private messaging is unavailable.
- The school calendar handles all-day entries and active assessment deadlines. It does not synchronize changes to external calendar apps. School identity supports four palettes and initials. Custom logo uploads and branded sign-in domains are not available.
- Communications are school-wide role notices only. Class/section/individual targeting, reply threads, notification scheduling/preferences, automatic alerts and external email/SMS/push delivery remain unfinished.
- Enrollment capacity/active-status checks, cross-schedule teacher/room conflict checks and referential deletion guards are not transactionally serialized across simultaneous requests. Academic/learning/timetable/transport/certificate mutations, audit writes and multi-student attendance saves are separate writes on standalone MongoDB. Library metadata audits also remain separate from metadata changes. Replica-set transactions and concurrency/recovery testing are needed before relying on these operations in production.
- Platform administration supports school counts, directory search and suspend/reactivate only; subscriptions, approvals, support management and platform settings are not complete.
- Question builders import CSV and JSON. PDF/DOCX/XLSX/PPTX extraction, OCR, AI question conversion and secure attachment storage remain outside these workflows.
- Fee invoices and verified offline receipt/refund tracking work, but there is no verified online payment gateway/webhook, automatic late-fee policy, provider refund, accounting integration or tax-compliant receipt system. Never use frontend payment-success claims as settlement evidence.
- School email verification and password-reset links persist, but real provider delivery, distributed IP/account abuse protection and recovery audit/alert policies remain unfinished. New production accounts require verification; local verification can be enabled explicitly. Existing legacy accounts require separate review. The in-memory verification request IP limiter is per-process, and the per-account email cooldowns are not comprehensive abuse protection.
- Google sign-in is not implemented. Email/password school accounts are supported.
- Timed assessments now support confirmed answer saves, refresh/reconnect recovery and read-only expired drafts, but do not automatically submit/finalize expired attempts. They still require further hardening before use for high-stakes examinations.
- Auditing, history-preserving CRUD/import/export, pagination, backups/restore, accessible form labeling, full role/tenant test coverage and deployment hardening remain incomplete.
- Legacy quiz APIs and profile statistics remain in the repository for compatibility. Their browser-scored results are not the school assessment engine and should not be used as examination evidence.

Use only development/test school data until these gaps are addressed. A successful build or the focused test suite is not certification that the full master specification is complete.
