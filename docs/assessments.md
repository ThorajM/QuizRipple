# Assessments and examinations

[SchoolSphere project guide](../README.md)

The following assessment behavior describes **Assessments / My Tests**, not the separate **Examinations** workflow below. Assessment starts and expiry timestamps are saved on the server. Reopening does not reset the timer. The server rejects unstarted, expired, wrong-class, wrong-school and repeated submissions. Student responses never include answer keys. Grades use question points rather than the number of submitted answers, and elapsed time is measured by the server.

Each selected answer is saved immediately to the student's server-side attempt. While saving, answer changes and submission are disabled. Wait for **Answers saved to your school account** before closing/refreshing. Resume restores confirmed choices and the original deadline, not a local browser-only copy.

Failed saves remain visibly unconfirmed and block submission. Use **Retry saving answers** after reconnecting, or explicitly discard local changes and reload the saved draft. Revision checks reject different stale changes from another window; replaying an already-applied save confirms it without overwriting newer answers. Unconfirmed answers have no offline queue and may be lost if the tab/device closes.

**Submit before time expires.** Saved drafts are not graded submissions. There is no automatic submission or deadline-extension grace period. Expired attempts with confirmed answers offer **Review saved answers** in read-only mode while the assignment, enrollment and school remain accessible. Expired saves/submissions are rejected by the server, not just disabled in the UI. Draft saves and final grades are separate writes; an autosave is never evidence of a submitted or passed test.

## Quiz JSON format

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

## Assessment question templates

In **Assessments**, use **Download CSV template** or **Download JSON template**. Replace the sample rows or questions and upload the edited file. The importer checks the question count and answer keys, then shows a preview. Select **Use imported questions** to load the checked file into the editable builder. The draft saves when you select **Save assessment draft**.

Save CSV files as UTF-8. Fields containing commas, quotes or line breaks can use standard CSV quoting. Double a quotation mark inside a quoted field. The `correct` value must match exactly one option’s text, ignoring case. The `points` and `difficulty` columns are optional.

```csv
question,option1,option2,option3,option4,correct
Water is a?,Liquid,Solid rock,Gas,Plant,Liquid
```

Each question needs 2-10 options, exactly one boolean `correct: true`, unique IDs when supplied, and positive points up to 10000. Imports support 1-200 single-answer multiple-choice questions. Other question types are not supported by this workflow.

## Scheduled examinations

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
