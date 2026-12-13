# SchoolSphere

SchoolSphere is a school-oriented React/Express/MongoDB application. The working UI covers school registration, membership, school profiles, academic setup, enrollment, teacher assignments, weekly timetables, attendance, library circulation, transport allocation, certificate issuance/verification, fee invoices and offline receipt/refund tracking, text homework/materials, grading and feedback, announcements, teacher-hosted multiple-choice assessments, scheduled eight-format examinations, student results, verified parent-child progress, and a basic platform school directory.

**This is not yet a complete school ERP or production-ready implementation of the master specification.** Online payment processing, secure file attachments, document extraction and several platform/communication workflows remain unfinished. The frontend uses React and Vite. Express and MongoDB handle the API and saved school data.

## Local setup

Requirements: Node.js 22.12+ (22 LTS), npm and a running MongoDB server. Configure an SMTP provider if you want the demo to send account emails.

1. Copy `backend/.env.example` to `backend/.env` and set `MONGO_URI` and a strong random `JWT_SECRET`. Configure Gmail using `EMAIL_USER`/`EMAIL_PASS`, or SMTP as described below. Set `CLIENT_ORIGIN` to the frontend's origin.
2. Leave `REACT_APP_API_URL` empty for local development. The frontend proxies API requests to `127.0.0.1:5000`. Set the variable to the API origin when the frontend and API are hosted separately.
3. Install dependencies with `npm ci` in both `backend` and `frontend`.
4. Start MongoDB, then run `npm run dev` in `backend` for automatic API restarts during development (`npm start` runs without watching).
5. Run `npm start` in `frontend` and open `http://localhost:3000`.

Alternatively, in VS Code choose **Tasks: Run Task > SchoolSphere: Start application** to start both development services. Do not start duplicate instances on the same ports.

To open the demo on a phone connected to the same network, use the **On Your Network** address printed by the frontend server. Keep `REACT_APP_API_URL` empty and leave both services running. For email links opened on the phone, use that same frontend address in the API's `CLIENT_ORIGIN`.

Do not commit `.env` files or real credentials. Gmail app passwords require an appropriately configured Google account. Email delivery is required for password reset and production school-account verification. Local development defaults to `REQUIRE_EMAIL_VERIFICATION=false`; new accounts are not falsely marked verified.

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

### Email configuration

For Gmail, set `EMAIL_USER` to the sender address and `EMAIL_PASS` to an app password, not a regular account password. For another SMTP provider, set `SMTP_HOST`, `SMTP_PORT` (usually `587`), optional paired `SMTP_USER`/`SMTP_PASS`, and a provider-verified `MAIL_FROM`, such as `SchoolSphere <school@example.com>`. These options are shown in both environment examples and forwarded by Compose.

`SMTP_SECURE=true` uses direct TLS, normally on port 465. False uses STARTTLS when available; authenticated SMTP requires STARTTLS. If unset/empty, direct TLS defaults on for port 465 and off otherwise. An unauthenticated local relay may omit both SMTP credentials. The shared transport is used for recovery and email-verification links; school notices remain in-app only.

Set `CLIENT_ORIGIN` to the actual UI origin so recovery emails point to the right application. The local Docker demo can use HTTP. Production email links require an HTTPS frontend origin. Configure your reverse proxy/web server to avoid logging reset secrets and use restrictive referrer/cache policies. The API redacts reset URL tokens in its own request log and marks recovery responses non-cacheable.

SMTP configuration and delivery failures produce explicit errors rather than fake success. Automated tests use mocked mail delivery; the recovery restart/browser verification uses a temporary identity-checked hashed challenge. Delivery to a real external mailbox has **not** been verified here and requires valid provider credentials.

New production school accounts require email verification; set `REQUIRE_EMAIL_VERIFICATION=true` to test this locally. Production cannot disable the requirement through that setting. School administrators receive no session or private school codes until verified. Self-registered teachers/students also need separate administrator membership approval; managed members must verify when required. Existing accounts are not automatically locked out or retroactively marked verified. The **Verify email** link requests another email using existing account credentials. Verification links store only a hash, expire after 24 hours, enforce a persisted one-minute resend cooldown and consume once without changing roles or approvals. If delivery fails after account creation, the API explicitly reports that the account was saved and offers the resend path rather than silently pretending registration failed. Standalone OTP/signup APIs now return HTTP 410; they no longer create independent accounts or retain plaintext pending passwords.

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

The following assessment behavior describes **Assessments / My Tests**, not the separate **Examinations** workflow below. Assessment starts and expiry timestamps are saved on the server. Reopening does not reset the timer. The server rejects unstarted, expired, wrong-class, wrong-school and repeated submissions. Student responses never include answer keys. Grades use question points rather than the number of submitted answers, and elapsed time is measured by the server.

Each selected answer is saved immediately to the student's server-side attempt. While saving, answer changes and submission are disabled. Wait for **Answers saved to your school account** before closing/refreshing. Resume restores confirmed choices and the original deadline, not a local browser-only copy.

Failed saves remain visibly unconfirmed and block submission. Use **Retry saving answers** after reconnecting, or explicitly discard local changes and reload the saved draft. Revision checks reject different stale changes from another window; replaying an already-applied save confirms it without overwriting newer answers. Unconfirmed answers have no offline queue and may be lost if the tab/device closes.

**Submit before time expires.** Saved drafts are not graded submissions. There is no automatic submission or deadline-extension grace period. Expired attempts with confirmed answers offer **Review saved answers** in read-only mode while the assignment, enrollment and school remain accessible. Expired saves/submissions are rejected by the server, not just disabled in the UI. Draft saves and final grades are separate writes; an autosave is never evidence of a submitted or passed test.

### Quiz JSON format

```json
[
  {
    "text": "Water is a?",
    "category": "Science",
    "difficulty": "easy",
    "points": 1,
    "options": [
      { "text": "Liquid", "correct": true },
      { "text": "Solid rock", "correct": false }
    ]
  }
]
```

### Assessment question templates

In **Assessments**, use **Download CSV template** or **Download JSON template**. Replace the sample rows or questions and upload the edited file. The importer checks the question count and answer keys, then shows a preview. Select **Use imported questions** to load the checked file into the editable builder. The draft saves when you select **Save assessment draft**.

Save CSV files as UTF-8. Fields containing commas, quotes or line breaks can use standard CSV quoting. Double a quotation mark inside a quoted field. The `correct` value must match exactly one option’s text, ignoring case. The `points` and `difficulty` columns are optional.

```csv
question,option1,option2,option3,option4,correct
Water is a?,Liquid,Solid rock,Gas,Plant,Liquid
```

Each question needs 2-10 options, exactly one boolean `correct: true`, unique IDs when supplied, and positive points up to 10000. Imports support 1-200 single-answer multiple-choice questions. Other question types are not supported by this workflow.

### Scheduled examinations

Use **Examinations** for single-choice MCQ, multiple-select, true/false, fill-blank, short-answer, long-answer, numerical and matching papers. This is separate from the older MCQ assessment/assignment workflow.

1. Select an administrator-created class, optional section and subject. Set the examination window, duration, passing marks and instructions.
2. Author questions in the builder or download the CSV or JSON question template, edit it, and upload it. Both templates contain examples of all eight question types. Select **Use imported questions**, then check the staff-only **Preview paper and keys**.
3. **Save complete draft**, review it, then **Publish reviewed paper**. Local unsaved edits block publication. Published content, keys, marks and timing cannot be changed; create another draft for a correction. Drafts and ended papers can be archived without deleting history.
4. An actively enrolled student opens the paper's instructions and explicitly starts during the scheduled window. Starting creates one persisted sitting; refreshing never resets its deadline. Numbered navigation, review markers and clearing a response do not submit the examination.
5. Wait for confirmed answer saves. Typing can continue while an earlier save is queued. A failed save retains its exact payload/revision and blocks further editing/submission until retried or explicitly replaced with the server draft. Incomplete numerical input is not converted into zero. Only confirmed server answers survive a refresh; unsaved text has no offline storage guarantee.
6. Submit the confirmed draft before expiry, or let expiry finalize its last confirmed answers automatically. The API rejects late writes using database time. A bounded worker scans up to 100 expired sittings every 15 seconds while the API is running; attempt reads also recover overdue finalization. Downtime/backlogs can delay processing, not extend the saved deadline.
7. Teachers open **Manage paper > Review saved responses**, award explicit whole marks, including zero, for every descriptive response and save feedback. Objective-only papers are evaluated automatically. Descriptive papers show pending totals rather than a misleading zero/pass until all manual marks are supplied.
8. **Publish evaluated result** is a separate action available only after the examination window ends and evaluation is complete. Published marking is immutable. Students and verified parents see released marks, feedback and weighted subject totals, never private answer keys/rubrics or another student's records.

Bounds and grading:

- Papers contain 1-200 questions, 1-1000 whole marks per question, up to 200000 marks total and a 1.5 MB structured-question limit. Durations are 1-240 minutes within a positive window of at most 24 hours, inside the class academic year in the school's timezone. Schedule fields display in the device's timezone.
- Choices and matching questions contain 2-10 entries; fill-blank keys contain 1-10 accepted answers. Multiple-select and matching are all-or-nothing. Blank matching normalizes Unicode, case and repeated whitespace.
- Numerical keys/responses are finite numbers from -1e12 to 1e12. Absolute tolerance is inclusive, from 0 to 1e9, defaulting to zero. Canonical decimal comparisons preserve boundaries such as 1.1 against 1 with tolerance 0.1.
- Written responses are limited to 10000 characters, fill responses to 500, teacher feedback to 2000, and a saved draft to 500 KB. Passing uses unrounded obtained marks against passing marks. A failed result is F; otherwise percentage bands are A >=90, B >=80, C >=70, D >=60, then P.
- Staff/student/result registers use 25 records per page. Subject totals cover all released results, not just the displayed page. A current subject-specific teaching assignment grants class-wide examination access, consistent with existing school access rules; teachers still manage only their own papers.
- New typed papers and sittings use `/api/exams`. Legacy unvalidated examination records remain in their original collection and are counted for staff review, not silently migrated. Old `/api/modules/examinations` operations return HTTP 410.

The examination CSV template uses a `type`, `question`, and `marks` column for each row. Fill the columns that apply to the question type.

| Question type | CSV answer columns |
| --- | --- |
| `mcq`, `multiple-select` | Enter choices in `option1` through `option10`. Put their 1-based positions in `correct`, for example `2` or `1\|3`. |
| `true-false` | Put `true` or `false` in `correct`. |
| `fill-blank` | List accepted answers in `correct`, separated by `\|`. |
| `short-answer`, `long-answer` | Use `explanation` for a private marking rubric. |
| `numerical` | Put the answer in `correct` and the optional absolute difference in `tolerance`. |
| `matching` | Use numbered pairs such as `left1` with `right1`, up to 10 pairs. |

The CSV and JSON files contain questions. Choose the class, subject, and exam window in the editor. In JSON, choice indexes begin at zero.

Example examination JSON array:

```json
[
  { "type": "mcq", "text": "Which number is prime?", "marks": 2, "options": ["2", "4"], "correctAnswers": [0] },
  { "type": "multiple-select", "text": "Select both primes.", "marks": 2, "options": ["2", "4", "5"], "correctAnswers": [0, 2] },
  { "type": "true-false", "text": "Earth orbits the Sun.", "marks": 1, "correctAnswer": true },
  { "type": "fill-blank", "text": "Water's chemical symbol is ____.", "marks": 1, "correctAnswers": ["H2O"] },
  { "type": "short-answer", "text": "Why do plants need sunlight?", "marks": 3, "explanation": "Private teacher rubric" },
  { "type": "long-answer", "text": "Describe the water cycle.", "marks": 5, "explanation": "Private teacher rubric" },
  { "type": "numerical", "text": "Calculate 0.5 + 0.5.", "marks": 2, "correctAnswer": 1, "tolerance": 0.1 },
  { "type": "matching", "text": "Match each country to its capital.", "marks": 2, "pairs": [{ "left": "India", "right": "New Delhi" }, { "left": "Denmark", "right": "Copenhagen" }] }
]
```

The server validates all keys and references even after a successful import. There is no PDF/OCR/AI conversion, report-card/PDF result export, ranking policy, proctoring or post-publication mark-correction workflow. Examination mutations and generic audit writes are separate operations, not cross-document transactions.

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

## Commands

| Directory | Command | Purpose |
| --- | --- | --- |
| `backend` | `npm start` | Start the API |
| `backend` | `npm test` | Run backend tests |
| `frontend` | `npm start` | Start the development UI |
| `frontend` | `npm run build` | Create the production UI build |
| `frontend` | `npm test` | Run frontend tests |
| `frontend` | `npm run lint` | Check the React and JavaScript source |

For focused library switching, stale transport-edit recovery, certificate-verification navigation, failed-answer-save recovery, exact money parsing, persistent transaction retries, examination recovery/import/result switching, personal notice read/history recovery and password recovery/session renewal: `CI=true npm --prefix frontend test -- --watchAll=false --runInBand --runTestsByPath src/components/LibraryWorkspace.test.jsx src/components/TransportWorkspace.test.jsx src/components/CertificatePage.test.jsx src/components/AssessmentAttempt.test.jsx src/components/FinanceTransactionForm.test.jsx src/components/ExamAttempt.test.jsx src/components/ExamsWorkspace.test.jsx src/components/NoticesWorkspace.test.jsx src/components/PasswordRecovery.test.jsx src/components/SchoolAccount.test.jsx`.

### Real-database regression tests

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

The current changes were also manually browser-tested with a temporary school: administrator onboarding, account creation, school profile editing, parent verification, teacher publishing/assignment, student submission (75% weighted score), parent progress and sign-out. Mobile parent/landing pages were checked at 390px width. Temporary test records were removed afterward.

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

Verification passed 70 backend tests, 64 frontend tests across 19 files and the Vite production build on Node 22. ESLint runs separately with `npm run lint`. Role tests cover school boundaries, granting and revoking permissions during an active session, conflict handling and access history. A profile regression also prevents loading-state changes from triggering repeated statistics requests. A production-process smoke test uses an isolated disposable test database to verify platform port binding, database readiness, CORS and graceful SIGTERM shutdown. Entry/session tests cover incomplete login responses, role routing, workspace/child restoration, unavailable sections, stale child/search responses, transient outages, revoked/stale-session boundaries and sign-out interruption/retry/timeout. These checks cover the documented workflows, not the entire master specification.

## SchoolSphere demo accounts

Set the backend's `MONGO_URI` to a dedicated demo database, such as `mongodb://127.0.0.1:27017/schoolsphere_demo`. Run `npm run seed` in `backend`, then start the API and frontend using the local setup above. Sign in with any of these accounts.

| Role | Email | Password |
| --- | --- | --- |
| Super Admin | superadmin@schoolsphere.local | SuperAdmin123! |
| School Admin | admin@demo-school.local | Admin123! |
| Teacher | teacher@demo-school.local | Teacher123! |
| Student | student@demo-school.local | Student123! |
| Parent | parent@demo-school.local | Parent123! |

The seed uses synthetic data for Class 10 in the current April–March academic year. The demo school uses the Asia/Kolkata time zone. It includes a linked parent and student, an assigned mathematics teacher, a timed assessment, homework, study material, a welcome notice, an attendance record, a Monday timetable and a library title.

For a quick walkthrough, sign in as the student and complete **Class 10 algebra practice** in **My Tests**. Then sign in as the teacher to see the submission in **Results**, or as the parent to see it under **My Children → Assessment progress**.

Use the seed only with an isolated development database. Rerunning it resets the demo account passwords and signs those accounts out. It keeps existing sample activity and assessment deadlines. Use a fresh demo database for a new walkthrough with fresh deadlines. If you set `SUPERADMIN_PASSWORD`, sign in with that password instead of the table default. Seeding is disabled in production.

Role destinations:

- Super Admin: `/platform`
- School Admin / Teacher / Student: `/school`
- Parent: `/parent`

## Deploying to Vercel and Render

Deploy **only the frontend to Vercel** and **the API to a Render Node web service**, with a separate persistent MongoDB database such as Atlas. There is intentionally no root-level npm package. Commit and push the deployment changes to the branch connected to both providers before redeploying; local edits do not change a cloud deployment.

### 1. Render: API

For a new service, import the repository as a **Blueprint** using [`render.yaml`](./render.yaml). For an existing service, keep it and update its settings manually; merely adding a Blueprint file does not reconfigure an existing manually created service.

| Render setting | Value |
| --- | --- |
| Service type / runtime | Web Service / Node |
| Root Directory | `backend` |
| Build Command | `npm ci` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |
| `NODE_VERSION` | `22` |
| `NODE_ENV` | `production` |
| `MONGO_URI` | Your Atlas connection URI, including a database name |
| `JWT_SECRET` | A strong random secret; the Blueprint generates one for a new service |
| `CLIENT_ORIGIN` | Your actual HTTPS Vercel/custom frontend origin, such as `https://your-school.vercel.app` |
| `REQUIRE_EMAIL_VERIFICATION` | `true` |

Let Render supply `PORT`; do not set it to the frontend port or run the API as a static site. The API binds to `0.0.0.0`, reports readiness only after MongoDB/index initialization, and handles Render's SIGTERM shutdown signal. Keep the existing `JWT_SECRET` stable when updating an existing service unless deliberately invalidating all sessions.

`MONGO_URI` must point to a database reachable from Render, **not** `localhost`, `127.0.0.1` or the Docker-only hostname `mongo`. In Atlas, create a database user, URL-encode password characters in its URI and permit your Render service's outbound IP addresses in Atlas Network Access. Give the user the application's database/index-management permissions. A paused cluster, wrong database credentials or blocked network access will prevent readiness; do not bypass the health check to conceal it.

Configure Gmail or generic SMTP as described under **Email configuration**, using dashboard environment variables, never Git-tracked secrets. Production registration requires working email verification.

**Render Free caveat:** the Blueprint's `free` plan is for preview/testing, not a production school. Free services sleep after inactivity, delaying requests and the in-process examination finalizer. Render also blocks outbound SMTP on ports 25, 465 and 587 for Free services. Use a provider-supported permitted SMTP port (for example 2525) or an appropriate paid service for supported SMTP delivery; do not disable mandatory production verification. Gmail's normal SMTP settings will not work on Render Free. See [Render's current limitations](https://render.com/docs/free).

After deployment, open `https://YOUR-API.onrender.com/api/health`. It must return HTTP 200 with `"mongodb":"Connected"` before testing the frontend.

### 2. Vercel: frontend

In the Vercel project's **Settings > Build and Deployment**, configure:

| Vercel setting | Value |
| --- | --- |
| Root Directory | `frontend` |
| Framework Preset | Vite |
| Node.js Version | 22.x |
| Install Command | `npm ci` |
| Build Command | `npm run build` |
| Output Directory | `build` |
| Environment variable | `REACT_APP_API_URL=https://YOUR-API.onrender.com` |

Use your real API URL **without** `/api` or a trailing slash. The variable is a public API address, not a secret; never put MongoDB credentials or `JWT_SECRET` in a `REACT_APP_*` variable. Set it for the intended Production/Preview environments, then redeploy: Vite embeds it at build time, so changing a dashboard value does not update an already-built site.

[`frontend/vercel.json`](./frontend/vercel.json) supplies build settings and SPA rewrites, including direct refreshes on `/school`, `/parent`, verification links and receipt pages. Set Root Directory to `frontend` so Vercel finds that configuration; do not leave stale project overrides pointing to the repository root, `dist`, a Next.js build or an old command such as `CI=false npm run build`.

The backend's `CLIENT_ORIGIN` must match the browser's actual frontend origin. Arbitrary Vercel preview URLs are not automatically authorized. Validate your stable production/custom domain first; Vercel deployment protection can also block public access independently of the app.

### 3. Redeploy and diagnose

1. Deploy the API and confirm its health response.
2. Set the resulting API URL in Vercel, then redeploy the frontend.
3. Open the public frontend, sign in, navigate to a workspace and refresh its URL. In browser Network tools, API requests must go to Render, not to the visitor's `localhost:5000`.

| Failure | Check |
| --- | --- |
| `ENOENT ... package.json` or missing build output | Correct each provider's Root Directory and use the commands above. |
| Build still calls `react-scripts` | Select the Vite framework preset and use `npm run build` with the output directory set to `build`. |
| `Cannot find ... index.js` | Render must run `npm start` in `backend`, which starts `server.js`. |
| Missing `JWT_SECRET` / `MONGO_URI` | Add real Render environment values, then redeploy. Example files are not loaded automatically in the cloud. |
| `querySrv ENOTFOUND _mongodb._tcp...` | The configured Atlas hostname has no resolvable SRV record. In Atlas, confirm the cluster exists and is available, then use **Connect > Drivers** to copy its exact connection string. Replace Render's `MONGO_URI`, fill in the database user's credentials and database name, save and redeploy. Do not guess the cluster hostname. If only one network fails to resolve the exact Atlas hostname, investigate that network's DNS resolver. IP allowlisting and password changes do not repair a nonexistent DNS record. |
| MongoDB selection/authentication/index error, HTTP 503 health | Check Atlas credentials, permissions, cluster availability and allowed outbound IPs in Render's runtime logs. |
| UI loads but login/API fails | Check the built `REACT_APP_API_URL`, exact `CLIENT_ORIGIN`, backend health and Free-service cold starts. |
| New account saved but verification email fails | Check the SMTP provider/credentials/port and Render plan restrictions; resend verification rather than creating duplicate accounts. |

Local checks use Node 22 and include `npm ci --dry-run` lockfile checks (not fresh installs), the strict CI build, the application tests and a real production-mode API startup/shutdown smoke test. They do **not** prove that your provider accounts, current dashboard settings, Atlas allowlist or external mail delivery are configured. If deployment still fails, inspect the **first error** in Vercel Build Logs or Render's Build/Runtime Logs; redact credentials and reset/verification links before sharing logs.

## Docker run

Start a Docker engine and check that `docker compose version` responds. On macOS you can start Docker Desktop or run `colima start` with Colima installed. Run the remaining commands from the repository root.

Create the root `.env` if it is missing. This command generates a JWT signing secret and keeps an existing `.env` intact.

```bash
test -e .env || (umask 077; printf 'JWT_SECRET=%s\n' "$(openssl rand -hex 32)" > .env)
```

The website defaults to port 3000. If another app is using that port, add `FRONTEND_PORT=3002` to the root `.env` and open http://localhost:3002. On a phone connected to the same network, use the Docker host's network address with that port. Set `CLIENT_ORIGIN` to the address you want in account emails. See [the Compose environment example](.env.example) for optional email settings.

```bash
docker compose up --build -d --wait
docker compose exec backend npm run seed
```

The seed command is optional for a fresh school. It adds the [demo accounts and records](#schoolsphere-demo-accounts) to the Compose database. Run it only when you want demo data.

Compose starts MongoDB, waits for the API to connect to it, then starts the frontend. The browser connects to Nginx on the published frontend port. Nginx serves React and forwards `/api/` requests to the API, which connects to `mongo:27017` on the internal Docker network. The website's `/api/health` endpoint checks that this path reaches a ready API and database.

Use `docker compose ps` to check container health and `docker compose logs --tail=100` to diagnose startup problems. Use `docker compose down` to remove the running stack. MongoDB keeps its records in the `mongo_data` volume across stops, rebuilds and ordinary `down` runs.

## Current limitations

- Scheduled eight-format examinations work, but document conversion, proctoring, ranking policies, report cards/PDF result export and post-publication mark corrections are not implemented. Legacy examination APIs are retired; old records need explicit review/recreation.
- The parent portal supports school notices/read history, verified linked children, published examination results, assessment progress, attendance, weekly timetables, library history, current transport, certificates, fee statements/receipts and text learning work, not private messaging or report cards.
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
