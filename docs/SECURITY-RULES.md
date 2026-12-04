# Firebase security rules

## Teachers & sharing — ✅ published 2026-12-04

Branch `feature/teachers-and-sharing` adds rules for sharing sets, folders and
tests, for classes, and for letting a teacher see a student's activity. They
were published on 2026-12-04, together with the exam rules below that were
still pending. Before publishing, the live text was compared with git: it was
exactly the version of commit 08685f9, so nothing was lost. The live rules are
now this file, word for word.

What they add, in plain words:

- **Shared sets and folders** (`sharedSets`, `sharedFolders`) are copies the
  owner makes when they choose "by link" or "public". Anyone with the link can
  open one, even without an account. Only "public" ones show up in search. The
  copy never contains the owner's email. Making a set private deletes the copy.
  Sharing a folder also shares its private sets by link, so the folder's link
  opens them; making the folder private again leaves the sets as they are.
- **Discover** (`/discover`) and author pages (`/u/<uid>`) only ever list
  "public" sets, folders and tests. No query sorts on the server, so no index
  has to be created for them.
- **Own tests** get a visibility too. Tests made before this keep working
  exactly as now (anyone with the link), and can now be opened signed out.
  Taking a test still needs an account. Correct answers are stored in the test,
  as before.
- **Classes**: whoever creates a class is its teacher. A student joins by
  themself; that also creates `users/{student}/teacherLinks/{teacher}` — the
  student's consent. **A teacher can read a student's activity only while that
  record exists.** The student can leave at any time, and the teacher can remove
  a student; either deletes it. Students cannot see each other.
- A class can be read only by its teacher and its students. The join screen
  reads the code's document (`classCodes/{code}`), which carries the class and
  teacher names. Joining needs the class's **current** code, so after the
  teacher makes a new one, a removed student cannot come back with the old link.
- **Assignments** (`classes/{classId}/assignments`) are written by the class's
  teacher and readable by the teacher and the class's students. Progress is not
  stored anywhere: it is counted from the student's activity.
- **Activity** (`activityEvents`, `activityDays`) is written by the student and
  readable by the student and their teachers only.
- Two existing web-only collections become readable by the student's teacher:
  `customTestAttempts` and `examAttempts`. **Nothing the iOS app reads or writes
  changes.**

No composite index is needed: every query filters on equality or on one
field's range, and none sorts on another field.

### Publishing them — in this order

The rules are shared with the live iOS app, and publishing **replaces** the
whole live text. So the live text is checked first, not assumed.

1. Firebase Console → **wordaround-97f86** → **Firestore Database** → **Rules**.
   Click in the editor, select all (Ctrl+A), copy, and keep that copy: it is
   the undo.
2. Compare it with the versions of `firestore.rules` in git (`git log --
   firestore.rules`). It should match one of them — normally `main`'s, or the
   one before the exam rules if those were never published. **If the live text
   has anything this file doesn't, stop**: it was added from somewhere else
   (the iOS side, the Console) and must be merged in here first.
3. Paste this branch's `firestore.rules` over it. No red marks in the editor →
   **Publish**. It takes effect within a minute.
4. Check right away: the web app (My stats loads, a set's Share dialog shows how
   it's shared, Discover opens) **and the iOS app** (sets, folders and notes
   still load).
5. Anything wrong: paste the copy from step 1 and Publish again.

Removing a student or deleting a class: delete the student's
`classMemberships/{classId}` and `teacherLinks/{teacher}` records and the
`members/{student}` doc **before** the class itself, or in the same batch — the
rules that let the teacher delete them look the class up. The web app keeps the
`teacherLinks` record while the student is still in another class of the same
teacher.

## Before that: exam rules (2026-11-18, 2026-12-02)

`firestore.rules` gained rules for the Exams section (`examAttempts`,
`examGoals`, read-only `entitlements`, own tests and `examItemStatus`). All of
them are live since 2026-12-04 at the latest. Everything below still holds.

## Status before that: ✅ nothing to do

The Firestore rules live on the project were reviewed on **2026-07-22** against
every path used by the web app and the live iOS app. **They are correct and
complete. No change is needed and none was made.**

`firestore.rules` in this repo is a verbatim copy of what is live, so the rules
now have a history and can be restored. That — not a security hole — was the
actual gap: they previously existed only inside the Firebase Console.

## Why they are fine

Every user's data lives under `users/<their uid>/…`, and each rule allows access
only when the signed-in user's id matches that path. Anything not explicitly
matched is denied by Firestore automatically. So:

- you can read and write only your own data;
- nobody else can read it, signed in or not;
- an unauthenticated request gets nothing.

Coverage check (all present):

| Path used by the apps | Covered by |
| --- | --- |
| `users/{uid}/folders/{id}` | its own rule |
| `users/{uid}/flashcardSets/{id}` | its own rule |
| `users/{uid}/readingItems/{id}` | its own rule |
| `users/{uid}/grammarReviewItems/{id}` | its own rule |
| `users/{uid}/grammarNoteTopics/{topicId}` | its own rule |
| `…/grammarNoteTopics/{topicId}/notes/{noteId}` | the `{document=**}` rule on topics |
| `…/notes/{noteId}/quizzes/{quizId}` | same `{document=**}` rule |

The Cloud Function in the iOS repo is a stateless Gemini proxy and never touches
Firestore.

`grammarNotes/**` and `grammarNoteQuizzes/**` appear in the rules but are not
written by current code — they look like an earlier, flat layout. They are
owner-scoped and harmless, and are left alone: removing rules for data that may
still exist would make that data unreachable.

## A simplification that was considered and rejected

Collapsing everything into one `match /users/{uid}/{document=**}` reads tidier
and would auto-cover future collections. It was **rejected**: it would also deny
the `users/{uid}` profile document, which the live rules allow. No code was found
that writes it — but "not found" is not "does not exist", and this project backs
a shipped iOS app with real users. Zero security gain, real regression risk.

## One thing to know when adding features

Because collections are enumerated one by one, **any new collection under
`users/{uid}/` is denied until a rule is added for it.** That fails closed (safe)
but shows up as a confusing "Missing or insufficient permissions" error. If you
add a Firestore collection, add a matching rule here and publish it.

## An honest caveat about card images

The app stores the `getDownloadURL()` result in `card.imageURL`. Those URLs carry
a Firebase download token that grants access to that one object **regardless of
any rule** — that is how Firebase is designed, and it is why images display in
`<img>` tags at all. Storage rules still stop anyone from browsing or guessing
other users' objects. Treat any image whose URL leaks as effectively public.

## Verification status

The rules were reviewed by reading, and cross-checked against every path in both
codebases. They were **not executed** here: the Firebase emulator requires
Java 11+ and this machine has Java 8, so it refuses to start.

The strongest available check is the Console's own **Rules Playground**
(Firestore Database → Rules tab), which runs a request against the live rules:

- `get` on `/users/<your uid>/folders/abc`, authenticated as your uid → **Allowed**
- the same path, authenticated as a different uid → **Denied**
- the same path, unauthenticated → **Denied**

Your uid is in **Authentication → Users → User UID**.

## If you ever do need to change them

1. Firebase Console → **wordaround-97f86** → **Firestore Database** → **Rules**.
2. **Copy the current text into a file first** — that is the undo.
3. Edit, watch for syntax errors (the editor flags them live), test in the
   Playground, then **Publish**. It takes effect immediately.
4. Open the web app *and* the iOS app and confirm data still loads.
5. To roll back: paste the saved copy and Publish again.

From the command line instead (needs the Firebase CLI and project access):

```bash
npx firebase-tools deploy --only firestore:rules --project wordaround-97f86
```

## Storage rules — still unreviewed

Only the web app uses Cloud Storage, for card images at
`users/{uid}/setImages/{setId}/{cardId}.jpg`. The live Storage rules have **not**
been captured or reviewed yet. `storage.rules` in this repo is a *proposal*, not
a copy of what is live — do not publish it without first comparing it to the
Console (**Storage → Rules**) the same way.
