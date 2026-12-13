# School guide

[SchoolSphere project guide](../README.md)

## Using the application

1. Open `http://localhost:3000/school` and create a school administrator account.
2. In **People**, create teacher, student and parent accounts. Alternatively, share the appropriate private join code. Self-registered members require administrator approval: verify their identity and role in **People**, then activate the account.
3. In **Academic setup**, create an academic year, set it current, and create its classes, sections and subjects. Enroll each student in a class and section, then assign teachers to their classes and optionally subjects. A member's text class label is not an enrollment.
4. Sign in as a teacher and open **Assessments**. Add questions in the builder or download a CSV or JSON template, edit it, and upload it. Review the answers, save the draft, then publish the assessment.
5. Open **Assignments**, select the published assessment and an administrator-assigned class, and enter a future deadline. Only school administrators can assign to all students.
6. Sign in as a student, open **My Tests**, start the assigned test, wait for answer-save confirmations and submit before the countdown expires. Confirmed answers survive closing or refreshing; the timer never restarts.
7. Review saved scores under **Progress** or sign back in as the teacher and open **Results**.
8. Use **Attendance** to load an enrolled section, explicitly mark every student, and save the register. Use **Reports and export** to review and download filtered attendance.
9. In **Homework and materials**, teachers can publish text homework, share reading material, review student responses, save marks/feedback and request revisions.
10. In **Timetable**, administrators select a class and section, add weekday periods with assigned teachers/subjects and optional room codes, then save. Teachers, enrolled students and verified parents can view the saved weekly schedule.
11. In **Library**, administrators add titles/copies, issue to an active teacher or student using their school email, and record returns from **Borrowing history**. Borrowers can view their own history.
12. In **Transport**, administrators save a vehicle, driver/contact, route and pickup/drop stops. Allocate active students by school email, select their stops and configure a monthly charge. Students can view their saved vehicle/driver and pickup/drop details.
13. In **Certificates**, administrators create a text template, issue a saved copy to an active student's school email, and open it to print or use the browser's Save as PDF. Anyone holding its verification code can check the minimal public registry.
14. In **School fees > Fee setup**, create categories and a class/year fee plan. In **Invoices and receipts**, issue an enrolled student's invoice with an optional fixed discount/scholarship. Open the invoice to record an already verified cash/bank receipt or refund, view its ledger and open a printable saved receipt. **Collection report** totals actual receipts/refunds by currency and date.
15. In **Examinations**, teachers build and preview a complete paper, save it and explicitly publish its class/section schedule. Students read the instructions, start once, wait for answer-save confirmations and submit. Teachers review saved responses, mark descriptive answers and separately publish fully evaluated results after the examination window ends.
16. Open **School notices** in any school/parent workspace. Staff use **Manage notices** to publish a role-targeted notice; administrators can target parents. Recipients mark their own notices read, refresh to recover that state and use **Notice history** for archived notices.
17. As administrator, verify a parent-child relationship in **People**. The parent can then sign in and view that child's published examination results, saved assessment results, attendance, timetable, library history, transport, certificates, fee statements/receipts, homework feedback and study materials.
18. Use **Sign out** in each workspace. The API revokes that token persistently; other signed-in devices retain their own sessions.

The former standalone quiz, practice, leaderboard and result-page URLs redirect to the school workspace. They are no longer part of the active school UI.

## Interface and sign-in

The public pages, sign-in forms and signed-in workspaces share a plum and cream theme, locally served fonts and original school illustrations. Use the moon or sun button to switch between light and dark. Profile preferences also offer **Auto (System)**. The preference stays in this browser. On phones, use **Menu** in the workspace to reach all sections.

- **Verify certificate** at `/certificates/verify` accepts the 32-character code or a verification link. It checks the local school registry. Anyone with the code can see the recipient, school, title, certificate number, date and status. The body of the certificate stays private.
- **Privacy** and **Terms** at `/privacy` and `/terms` include section search, direct links, reading progress and a print view. On a phone, expand **On this page** for the index. Acknowledgements are saved only in the browser. These are sample documents. Review and replace their claims, dates and contact information before school deployment.

Top-level school sections now use URLs such as `/school?view=attendance`. Refresh and browser Back/Forward retain the selected section. Parent child views retain the section and an opaque child ID in the URL; the server's verified child links are loaded before rendering child records. Switching children cannot show a late response from the previous child. Unavailable role sections and unlinked child URLs display explicit guidance instead of blank or unauthorized panels. Active **My Tests** assessment URLs restore the authorized saved attempt; the server remains the source of answers and timing.

Platform directory search is submitted deliberately, retained across refresh and guarded against stale responses. Failed directory and parent-link loads offer explicit retry actions rather than presenting a failed request as an empty result.

Sign in once with your school account; the server determines the role. Protected pages check the saved session with the API. A temporary connection failure, timeout or server outage keeps the saved session and offers **Try again** instead of forcing another login or briefly showing private content. An actual HTTP 401 clears the expired/revoked session and returns to sign-in, including the mixed public/private school route. Session checks cannot clear a newer session when an older request completes late. Sign-out, account deactivation and access restrictions remain enforced.

**Sign out** removes saved browser credentials immediately, before waiting for persistent server revocation, and removes private workspace content while confirmation is pending. This prevents a quick navigation from retaining a token the server has already revoked. The revocation request uses keepalive; failures or a 15-second timeout explicitly distinguish local sign-out from unconfirmed server revocation and offer retry. A late response cannot clear or redirect a newer sign-in. Clearing credentials or closing the page is not, by itself, proof that the server revoked a previously copied token.

Saved school records live in MongoDB, not in static browser data, and refresh fetches them again. Wait for save confirmation before leaving a form. Unsaved editors, some module-internal tabs and report filters are not universally restored; URL navigation is not an offline autosave mechanism. Both the API and MongoDB must be running. Hosting only the frontend as a static site will not make these workflows operational; remote use needs a deployed API, persistent database, correct frontend API URL/origins, HTTPS and the deployment hardening listed below.

Browser checks covered the landing, sign-in and onboarding layouts at 360, 390, 768 and 1440 pixels; school workspace width/compact-menu behavior at those widths; all 18 administrator sections at 360 pixels without page-width overflow or visible API errors; parent fees/verified child selection across refresh and all nine parent child-information views; teacher homework across refresh; platform search across refresh; sign-out credential removal, old-token rejection and subsequent administrator sign-in. A real library title was created, confirmed after refresh and deleted afterward. A simulated verification-service outage was also recovered without signing in again.

## Account access and password recovery

- School administrators, teachers, students and parents can open **Account security** in their own workspace. Enter the current password and confirm a new password. Passwords require at least 6 characters and at most 72 UTF-8 bytes; multi-byte characters count toward the byte limit.
- A successful change renews the current browser session. Other sessions are rejected by the API on their next request. Administrator-managed password changes in **People** and completed password resets invalidate all previous sessions and outstanding reset links. Ordinary sign-out still revokes only the current token.
- On the sign-in page, choose **Forgot your password?**. Requests for unknown/inactive accounts and requests within the one-minute email cooldown return the same conditional confirmation. The browser retains the email and enables resend after 60 seconds; this is not proof that a mailbox exists or received a message.
- Reset links are single-use, expire after one hour, survive API restarts and store only a SHA-256 token hash in MongoDB. Expiry is enforced at consumption, not by a cleanup timer. Concurrent/repeated consumption cannot change the password twice. Failed SMTP delivery removes that request's stored secret without changing the password; the cooldown remains.
- Interrupted password-change requests may have completed. Sign in with the new password; if that fails, try the old password. The application does not claim a successful change without a confirmed response/session renewal. A late response cannot restore a session after the user signs out.

## School workspace

Open **http://localhost:3000/school** and choose **Create a school**. The school administrator can:

- Create the school and receive a unique school code.
- Share separate teacher and student join codes from **People → Join codes**.
- Add teachers and students directly.
- Add parents, edit member names/classes/passwords, and deactivate/reactivate member accounts. Deactivation retains history and blocks existing school sessions.
- Edit the school's name, address, curriculum and contact information.
- Configure the school's IANA timezone, academic years, classes, sections, subjects, enrollments and teaching assignments.
- Set the current year, edit academic records, delete unused setup records and view academic/attendance audit history.
- Mark attendance, correct saved registers and export filtered reports.
- Publish class/section homework and text study materials; review, grade and request student resubmissions.
- Create, edit and delete weekday timetables, with teacher, room and section overlap validation.
- Manage library titles/quantities, issue/return copies, review overdue loans and calculate fines.
- Configure transport vehicles/drivers/routes/stops, allocate students and view route-wise rosters.
- Manage text certificate templates, issue immutable saved copies and revoke incorrect certificates.
- Manage class fee plans, issue frozen student invoices, record verified offline receipts/refunds, print saved receipts and review currency-separated collections.
- Verify parent-child relationships for progress access.
- Create or upload quizzes in JSON or CSV format.
- Publish quizzes and assign them to the whole school or a specific class.
- Post notices for teachers, students, parents or everyone; review history and archive notices without deleting personal read confirmations.
- Review submissions and student progress.
- Schedule class/section examinations with eight question formats, review written-answer grading and publish private results.

Choose **Join a school** to request registration with a teacher or student join code. No session token is issued until the administrator activates the account and the member signs in. Administrators must verify the requested role and class before activation. Keep teacher join codes private. Only administrators receive join codes from the membership API. By default, teachers can manage their own assessments and their assigned classes' tests, submissions and attendance; administrators can review the whole school. Students receive their enrolled classes' assignments and their own progress. Announcement audiences are enforced by the API.

### School identity

The school administrator can open **School profile** to preview four colours and enter up to four letters or digits for the crest. Select **Save school profile** to apply the choice. A custom crest shows the school name in the sidebar. To restore the default, choose **Orchard plum**, clear the initials and save.

The school stores this selection in MongoDB. Staff, students and linked families see it when they next open or refresh their workspace. Light and dark mode remain personal browser preferences. The public site, sign-in screen and platform administration keep the SchoolSphere identity.

### School calendar

Open **School calendar** to browse months and select a day. Select **All dates** to see the full month again. Administrators can add an all-day event, holiday, deadline or meeting, with an optional location and details. Every member of the school can see these entries. Avoid adding private student information. Use **Edit event** to change or remove a saved entry.

School, teacher and student dashboards show upcoming dates. The calendar also shows active assessment deadlines from the assignments available to that account, timed in the school’s time zone. Deadlines are read-only here. Parents see school-wide events. Holidays are informational and do not automatically cancel periods or attendance.

**Export month** downloads an iCalendar file for the displayed month. An import creates a snapshot. Later changes and cancellations do not update copies already saved on a device.

### Report cards

Students can open **Report cards** for their own work. Parents can select **Report card** under a verified child. Administrators and teachers with all three school-wide permissions for attendance, examinations and assessment results can search for a student by name, class or email.

The starting period covers the last 90 days. Select up to 366 consecutive days, inclusive, in the school's time zone. Results use the submission date. Examination marks appear only after publication. Assessment and exam totals are calculated separately from earned and available points. Attendance counts cover recorded days only. The class shown is the current class.

Use **Print / Save PDF** and choose the browser’s PDF destination or a printer. This is a live summary of school records. A school that requires approved, locked term reports will need a separate review and publication process.

### Staff roles and permissions

Sign in as the school administrator. Select **Roles & access** or choose **Manage access** on a teacher in **People**. Select an active teacher, pick a preset, review each school-wide permission and select **Save access**. Teachers keep their usual login, assigned classes and teaching tools. No migration or reseeding is required.

| Preset | Added school-wide permissions |
| --- | --- |
| Teacher | None |
| Principal | All seven permissions below |
| Academic Supervisor | Academic setup, timetable, attendance, assessment results |
| Dean | Attendance, examinations, assessment results, school notices |
| Exam Coordinator | Examinations, assessment results |
| Librarian | Library |
| Custom role | Choose one or more permissions |

Each teacher has one preset with an individually editable set of permissions. The title is descriptive. The server checks the saved permissions on each request. Existing browser tabs need a refresh to update menus and previously loaded data.

- **Academic setup** manages years, classes, sections, subjects and student enrollment.
- **Timetable** manages weekly schedules across classes.
- **Attendance** allows marking, corrections, reports and exports across classes.
- **Examinations** includes all papers, private marking keys, grading and result publication. Grant this only to trusted exam staff.
- **Assessment results** reads submissions and scores across the school. Assessment authorship and class assignment rules stay unchanged.
- **School notices** adds all audiences, parent-only publication and archival of other authors’ notices.
- **Library** manages the catalogue, loans, returns, circulation history and synchronization.

The school administrator retains exclusive control of staff access, membership, private join codes, family verification, teacher-to-class assignments, the school profile and the school audit log. These presets do not grant management of fees, transport or certificates. No teacher can delegate access to another user.

To revoke permissions, choose **Reset to Teacher** and confirm with **Remove extra access**. Deactivation blocks access but retains the assignment for later reactivation. Remove extra access separately if the duties have ended. **Access history** retains the last 25 changes per teacher, including the administrator, time, role transition and resulting permissions. Concurrent changes use a revision check. If a save conflicts, refresh and review the current assignment before trying again.

Use **Find a page** or **Ctrl/⌘ + K** in the school workspace to search the pages available to your role. Staff can review assessment scores in **Results** and students use **Progress**.

### Academic setup and attendance

- Class names can repeat in different academic years, but not within the same school/year. On startup, the API installs the school/year/name unique index before removing the exact legacy school/name index. This idempotent migration does not change or delete class documents; the database account needs index-management privileges. Startup fails if migration fails.
- Enrollments preserve the student and year. Promote or withdraw an existing active enrollment before creating the next year's enrollment; enrolled classes cannot be moved between years. Teaching assignments retain history through active/inactive status. A subject-specific teaching assignment grants class-wide attendance/test access across sections, not subject-only or section-only access.
- Classes and sections have capacity checks. Referenced academic records cannot be deleted. Academic changes and attendance corrections record administrator-readable before/after audit information.
- Registers use active enrollments and active student accounts. Every roster student needs an explicit status: present, absent, late, half-day or leave. Invalid batches are rejected before writes. Saving the same register corrects existing student/date entries rather than duplicating them.
- Marking dates must fall within the class's academic year and cannot be in the future in the school's timezone. New schools default to UTC; change this in the school profile.
- Reports have 50 rows per page and totals for the entire filtered period. Students see only themselves; parents must select a verified linked child; teachers without school-wide attendance access must select an assigned class. CSV exports apply the same scope, quote fields and neutralize formula prefixes. Report ranges are limited to 366 days and exports to 10,000 rows.
- Legacy academic/attendance endpoints under `/api/modules` return HTTP 410; use `/api/academics` and `/api/attendance`. Pre-existing assessments without a class ID retain legacy text-class matching for students; new class assessments require canonical enrollment. Teachers must have a current class assignment to manage class-targeted work.

See [Assessments and examinations](assessments.md) for question templates, assignments and grading.

### School notices and personal read history

- Every school member, including approved parents without a linked child, can open **School notices**. This feed is school/role scoped, not a way to access child-specific records. Child records still require a separately verified link.
- Administrators publish to teachers, students, parents or everyone. Teachers retain their existing ability to publish to teachers, students or everyone; parent-only broadcasts require an administrator or delegated notice manager. **Everyone includes parents** and the publication confirmation says so.
- Notices are plain text, limited to 180 title characters and 3000 message characters. Publication requires an explicit confirmation. They are in-app records, not evidence that an email, SMS or push notification was delivered.
- **Mark as read** persists only the current account's first read timestamp. Retries/concurrent confirmations do not duplicate or change it. Other accounts' unread state is unaffected; the UI's unread count is personal, not a recipient delivery/read report.
- Inbox, received history and staff management views have 25 rows per page and totals/unread counts across the entire selected view. Administrators and delegated notice managers manage all school notices. Other teachers manage their own. Role/tenant scope is checked again for direct read/archive requests.
- Authors, delegated notice managers and school administrators can archive with a revision check. Archival removes a notice from inboxes and overview cards but retains the original text, archive actor/time and personal read state in history. Published text cannot be edited or deleted through these APIs; archive and post a correction.
- Existing notices remain usable without rewriting old records. `/api/school/announcements` publishes validated notices; `/api/communications` supplies the scoped feed/history, personal read confirmations and archival.
- This is not the full communications specification: class/section/individual addressing, private reply threads, scheduled/automated reminders, notification preferences, email/SMS/push delivery and delivery tracking are not implemented.

### Homework and study materials

- Teachers can author records only for administrator-assigned classes and edit/review their own work. Administrators can manage the whole school. Optional sections and subjects must belong to the selected class.
- Save homework as **draft**, edit/publish it, or **close** it to stop submissions. Students see published/closed work, never drafts. Materials are visible to enrolled classes while **active** and hidden when **archived**.
- Students submit text responses once. A teacher must explicitly request **resubmission** with feedback before a response can be replaced. Late responses are accepted and marked **late** while homework remains published.
- Teachers review saved responses and assign marks between zero and the homework total, or request a revision. Revision checks reject stale edits and simultaneous grading overwrites. Submitted work cannot be deleted, moved to another class/section/subject, returned to draft or have its marking scale changed.
- Verified parents have read-only access to their child's homework, marks, feedback and active materials. Historical submitted homework remains visible after enrollment withdrawal; new class material and submission access do not.
- Lists and staff submission reviews use 25 records per page. Content/responses are limited to 20,000 characters, feedback to 3,000, and titles to 160. Text is displayed as text, not executable HTML.
- This is a text workflow, not file storage: file attachments, document extraction and AI conversion are unsupported. Legacy `/api/modules/homework`, `/api/modules/homework-submissions` and `/api/modules/materials` endpoints return HTTP 410; use `/api/learning`.

### Weekly timetables

- Administrators manage one schedule per class/section/weekday with 1-20 named periods. Use same-day `HH:mm` times in the school's timezone; overnight periods are unsupported.
- Each period requires an active teacher assigned to the class and a subject offered in that class. Optional room codes are trimmed and uppercased. Periods in a section cannot overlap; adjacent periods are allowed.
- Teacher and room overlaps are checked against other validated schedules on that weekday, including other classes/sections whose academic years overlap. Disjoint years can reuse the same teacher/room/time.
- Teachers can read assigned classes; students see their active enrolled section; parents select a same-school verified linked child. Administrators and teachers with timetable permission can save or delete schedules. There is no dummy schedule or student editing.
- Editing/deletion requires the displayed revision; stale or concurrent updates return HTTP 409. Scheduling changes are audited. Referenced subjects cannot be deleted/removed, and scheduled classes/sections/years cannot be moved in ways that invalidate the schedule.
- Older generic timetable records remain stored but are not published as validated schedules. Administrators see a review warning and can enter validated periods using **Edit schedule**, or delete the older record. Legacy `/api/modules/timetable` returns HTTP 410; use `/api/timetable`.
- Administrators must update schedules after staffing changes. This is a recurring weekly timetable, not a calendar with holidays, substitutions, breaks or cancellations. Cross-document conflict checks are not transactionally serialized; see production limitations below.

### Library catalogue and circulation

- Administrators manage titles, author, ISBN, publisher, category and 1-1000 physical copies per title. Availability is derived from outstanding loans, not an editable counter. Quantity cannot fall below outstanding loans; a title with loans cannot be archived.
- Issue to an active teacher or student in the same school by email, with a due date from today through the next 366 days. Each borrower may hold one outstanding copy of each title. Administrators and teachers with library permission can issue and return books. Catalogue access is school-wide, independent of teaching assignments/enrollment.
- Catalogue and history use 25 records per page. Teachers without library permission and students see their own history; parents see only a selected, verified linked child's history. Administrators and delegated librarians can filter active, overdue and returned records. Borrower lists/recovery events are not exposed through the public catalogue.
- The due date is a school-calendar date, not a UTC end-of-day timestamp. Fines begin the following school day and use a daily rate saved at issue, in a selected supported currency. The API accepts integer minor units, 0-100000 per overdue day; the UI converts currency amounts using that currency's decimal precision. A return freezes the calculated fine. **Fine calculation does not record payment, collect money or issue a receipt.**
- Stock reservations/releases and a bounded recovery event commit atomically in one title document, preventing last-copy oversubscription and duplicate returns. Borrowing history/audits are projected idempotently; if interrupted, the inventory change and pending event remain stored. History requests return HTTP 503 rather than silently showing incomplete results.
- If a save reports pending synchronization or a process stops during circulation, an administrator should click **Recover pending circulation**, then refresh. Recovery processes up to 25 pending titles per call and reports if another run is required. There is no background recovery worker. The event queue is bounded to 100 events/title; outstanding loans are bounded by quantity.
- Referenced titles cannot be deleted; archive them after all copies are returned. Older stock needs explicit administrator review before use, and the legacy editable availability counter is ignored. Older loan history is flagged separately, not silently converted. Titles with unresolved legacy loans require a separately planned reconciliation/migration; no automatic migration or legacy-loan editing is provided.
- Legacy `/api/modules/library` returns HTTP 410; use `/api/library`. Reservations, renewals, lost/damaged-copy handling, barcode scanning, fine settlement and automated overdue notifications are not implemented.

### School transport

- Administrators manage vehicles with 1-200 seats, driver name/telephone, route name and up to 50 distinct pickup/drop stops. Each stop has a valid same-day pickup time and later drop time in the school's timezone. Complete driver/contact/route/stops before assigning students.
- The current operating model is **one route per vehicle and one active vehicle per student**, not multi-shift fleet scheduling. Registration is normalized to uppercase letters/numbers without spaces/hyphens and must be unique within the school, including archived vehicles.
- Allocate active students by exact school email, select pickup/drop stops and configure a monthly fee/currency. Edit a current allocation's stops/charge without freeing its seat; moving to another vehicle requires removal and reallocation. Fees use integer minor units, 0-100000000 per month. This does not create invoices, collect payments or produce receipts; removing an allocation does not refund money.
- Seat count and allocations live together in a bounded vehicle document. Revision-checked updates prevent capacity overruns, stale changes, duplicate removals, deletion of allocated stops and archiving while occupied. A partial unique index prevents simultaneous allocations of the same student to different active vehicles. Startup waits for these vehicle indexes and fails explicitly if they cannot be installed; index-management privileges are required.
- Vehicle directory and current route rosters use 25 records per page. **View vehicle roster** filters the report. Students see only their own allocation; verified parents select their linked child. They receive the vehicle, route, driver contact, their own pickup/drop stops and monthly configured fee, not the other passengers. Teachers do not have transport administration or passenger-directory access.
- Remove existing allocations before moving students to another vehicle or archiving a vehicle. Deactivating a student does not automatically release their seat. Vehicles with allocation history cannot be hard-deleted. Mutation audits are available in the academic audit view, but audits and transport mutations are separate writes; interruption recovery/transactional audit guarantees still need production hardening. Refresh transport after a conflict; refreshing clears open transport editors.
- Older vehicle records require explicit review. Separate legacy route records are flagged, not automatically published or migrated; a referenced legacy vehicle cannot be reviewed/deleted until those routes are reconciled separately. No legacy-route migration UI is supplied. Legacy `/api/modules/vehicles` and `/api/modules/transport-routes` return HTTP 410; use `/api/transport`.
- GPS/live tracking, driver accounts, shift calendars, holiday cancellations, travel attendance, fleet maintenance/compliance, transport billing/payment integration and downloadable transport reports are not implemented.

### School certificates

- Administrators create/edit/archive text templates for bonafide, transfer, character, course and achievement certificates. Templates require a name (80 characters), title (160), body (6000), signatory name/title (120 each), supported type and active/archived status.
- Body placeholders are `{studentName}`, `{schoolName}`, `{className}`, `{issueDate}` and `{certificateNumber}`. Unknown/incomplete placeholders and literal braces are rejected. Text is escaped by React, not interpreted as HTML. Rendered text is limited to 20000 characters; student names to 160 and combined class/section labels to 240.
- Issue by an active student's exact school email. Choose a real date no later than today in the school's timezone. A school-local number can contain 1-40 letters/numbers, slash, dot or hyphen; leaving it blank generates a random identifier. The school code is always prefixed, and certificate numbers cannot be reused.
- Issuance saves the school name/address/contact, student name, active canonical class/section (or explicit `Not currently enrolled`), rendered text and signatory. Conflicting/malformed active enrollments block issuance. Later school, student, enrollment or template edits do not change the saved copy.
- Issuance and template changes use revision checks; issuing also advances the template revision, so refresh a stale template editor. Archive unused templates instead of deleting them. Saved certificates cannot be edited or deleted; revoke with a reason (up to 500 characters) and issue a new number to correct them.
- Administrators see the school's register. Students see their own copies; parents must select a verified linked child. Teachers do not have certificate access. Templates and registers use 25 records per page.
- Open a saved copy to **Print / Save as PDF**, then choose the browser's PDF destination. Revoked copies visibly state their status and disable the supplied print button; browser/manual copies cannot be recalled. The application does not generate downloadable PDF files on the server, supply image layouts, QR codes, electronic signatures or cryptographic signatures.
- Public `/certificates/verify` accepts the saved 32-character code. Verification returns only recipient, school, number, title, type, issue date and registry status, never the full text, contact details, student IDs or revocation reason. Treat the code as shareable personal information and distribute it only to intended recipients. Revoked records are not valid; inactive/missing schools report `school-unavailable`. Check current status before accepting any printed copy.
- The API waits for certificate-number/code unique indexes before readiness. Certificate/template mutations and audit writes are separate writes, not transactionally guaranteed. An interrupted save can leave an issued record even if the request reports failure; refresh the register before issuing again.
- Older generic certificate records are flagged, excluded from saved-copy/public verification views and require separate reconciliation or verified reissue. Legacy `/api/modules/certificates` returns HTTP 410; use `/api/certificates`.

### School fees and offline receipts

- Administrators create/edit/archive fee categories and class/year plans with 1-25 named charge lines. The due date must be within that class's academic year. New/changed lines require active categories; unchanged saved lines may retain an archived category. Invoiced plans cannot move classes. Setup changes do not rewrite issued invoices.
- Amounts are integer currency minor units, bounded at 100000000 per amount/plan/invoice. The UI parses decimal text at the selected currency's precision without floating-point rounding; for example INR 1250.50 is 125050, JPY 1250 is 1250, and KWD 12.345 is 12345. Excess precision, negative values and exponent notation are rejected. Currencies are never added together.
- Issue by an active student's exact school email and one active canonical enrollment matching the plan class/year. Fixed discounts/scholarships cannot exceed the gross charges; a positive reduction needs a reason. Full scholarships create a zero-payable, fully covered invoice without a cash receipt.
- Invoices freeze the school/student/class/year/plan identity, charge lines, currency and reduction. A local number can contain 1-40 letters/numbers, slash, dot or hyphen; blank generates a number. The school code is always prefixed. Only one issued invoice per student/plan is permitted. Corrections require refunding retained funds, voiding with a reason and issuing a new number; history is never deleted.
- **This module records transactions; it does not collect money.** Only record cash already received/returned or a bank transaction independently checked by the school. Explicit confirmation is required. Card/UPI/gateway claims are rejected, not marked paid. Transaction dates cannot be school-calendar future dates; refunds cannot predate their original receipt.
- Each receipt/refund uses a stable retry key. Overpayment/over-refund and conflicting revisions are rejected. Original receipt amounts remain unchanged; refunds append their own date, method, reference, reason and recorder. Up to 100 receipts per invoice and 10 refunds per receipt are supported.
- Bank transactions require a unique school-wide 3-120 character reference using letters/numbers, slash, dot, underscore or hyphen. References are normalized uppercase and remain reserved after refunds/voiding. Financial indexes are initialized before API readiness. Invoice balance, ledger and revision changes are atomic within a single MongoDB document.
- Failed or interrupted receipt/refund requests lock the original payload rather than silently creating a new transaction key. Retry the same entry, including after a refresh in the same browser tab. Pending retry details are saved in that tab's session storage before sending. If the record changed, **Review latest ledger**, confirm whether the entry already exists, then explicitly clear the pending entry before entering a genuinely new transaction. Closing the tab or clearing browser storage can lose the retry details; always reconcile the ledger before re-entering money.
- Administrators see school-wide or selected-student statements. Students see only their own; parents must select a verified linked child. Teachers do not have finance access. Categories, plans and statements use 25 records per page. Statement totals cover the complete selected filter, not only the displayed page. Overdue is an outstanding invoice whose due date is before school-calendar today.
- Collection reports cover up to 366 school-calendar days and sum actual receipt/refund dates, including transactions on later-voided invoices. Private saved receipts open at `/fees/invoices/:id/receipts/:paymentId`; parents also need the selected child query. The print action opens the browser's print dialog; receipt pages show original amounts and current refund history. These are school-recorded receipts, not gateway verification, digitally signed documents or jurisdiction-specific tax invoices.
- Financial source records include recorder IDs/names/timestamps, but generic audit writes remain separate. Category/plan/invoice issuance and audits are not transactionally guaranteed; an interrupted issuance can still create an invoice. Refresh before reissuing. Plan issuance increments its revision, so refresh a stale plan editor. There is no general-ledger accounting, automatic late-fee policy, online settlement/webhook or bulk billing integration.
- Old generic finance data stays in its original collections and is counted as needing reconciliation; unvalidated floating-point balances are not silently migrated or published. Legacy `/api/modules/fee-categories`, `/fee-structures`, `/student-fees`, `/payments` and their nested operations return HTTP 410; use `/api/finance`. This module does not settle library fines or collect configured transport charges automatically.
