# Code review — `refactor/code-review`

Branch cut from `main` on 2026-12-02 (there is no `develop` branch in this repo).
Nothing is pushed.

## Architecture summary

The brief assumed Next.js. **This project is not Next.js.** It is a client-only SPA:

| Layer | What it is |
|---|---|
| Build | Vite 6 + React 19 + TypeScript (strict), Tailwind v4, deployed to Cloudflare Pages |
| Routing | TanStack Router, file-based (`src/routes`, `_authed` = auth-gated), auto code-split per route |
| Data | Firebase Web SDK v11: Auth, Firestore (IndexedDB offline cache, multi-tab), Storage. TanStack Query for caching; Zustand for UI/session state |
| Services | `src/lib/*Service.ts` (Firestore I/O + mapping), pure domain logic in `src/lib/*.ts`, hooks in `src/hooks` |
| AI | No server code in this repo. All AI goes to a Cloudflare Worker (`VITE_AI_WORKER_URL`, source lives in the iOS repo) holding the provider keys. Third-party public APIs called directly: LanguageTool, MyMemory, Datamuse, Wikipedia |
| Security rules | `firestore.rules`, `storage.rules` (copies of what is live; publishing is manual) |
| Env | Only `VITE_*` Firebase web config + Worker URL. None are secrets |
| Tests | Vitest + Testing Library (121 files), Playwright e2e |

So several checklist items do not apply: no server components, no API routes / server
actions, no Admin SDK, no `next/image` / `next/font`, no hydration.

## How the audit was done

572 source files / ~72 k lines. I did **not** read every line of every file. The audit was:
pattern sweeps across the whole tree (listeners and timers without cleanup, `onSnapshot`,
`any`/`as`/`!`, `eslint-disable`, swallowed errors, `dangerouslySetInnerHTML`, `_blank` links,
dynamic `href`/`src`, fixed-24-hour date maths, duplicated helpers, unused exports/files/deps,
icon-only buttons), plus full reads of the security surface (rules, env, Firebase init, AI client
and every service that calls the Worker), the Firestore services for sets / folders / progress /
grammar topics, account deletion, the data hooks and every `exhaustive-deps` suppression.
Screens were read only where a sweep flagged them.

Overall the code is in good shape: strict TS, no `any` in hand-written code, no `console.log`, no
`innerHTML`, owner-scoped rules, every `eslint-disable` is deliberate and explained.

## Before / after

| | Before | After |
|---|---|---|
| `tsc -b --noEmit` | 0 errors | 0 errors |
| `eslint . --max-warnings 0` | 0 problems | 0 problems |
| Unit tests | 118 files / 1177 passing | 121 files / 1190 passing |
| `vite build` | OK, 1 chunk-size warning | OK, 2 chunk-size warnings (the two vendor chunks) |
| Entry JS chunk | **1,654 kB** (429 kB gzip) | **229 kB** (67 kB gzip) + cached `vendor-*` chunks |
| Diff vs `main` | | 86 files, +584 / −531 (≈ +40 code, the rest tests and this file) |

Bundle detail after: `vendor-firebase` 615 kB, `vendor-icons` 539 kB, `vendor-react` 194 kB,
`vendor-tanstack` 132 kB. Total first-load bytes are about the same; the win is that an app-only
deploy no longer forces returning users to re-download 1.4 MB of unchanged libraries.

## Findings

| # | Sev | Where | Problem | Status |
|---|---|---|---|---|
| 1 | **Critical** | Worker (`cloudflare/wordaround-gemini-proxy/src/index.js:34`, iOS repo) | The AI Worker has **no authentication and no rate limit**, and sends `Access-Control-Allow-Origin: *`. Anyone who finds the URL (it is in the public JS bundle) can spend the Gemini / OpenAI / Cohere / Azure / Unsplash quotas. | **Drafted, not deployed** — `docs/worker-auth/` (see below) |
| 2 | High | `src/lib/aiClient.ts`, `grammarCheck.ts`, `essayAssistance.ts` | Timeout raced with `Promise.race` and the timer was never cleared: 45 s / 20 s after the request started it still aborted the controller, which could cut off a response body still downloading. Also leaked an abort listener on the caller's signal. | Fixed `62f4fd9` |
| 3 | Medium | 9 services (`azureSpeech`, `describePicture`, `listeningTranscribe`, `pronunciationTrainer`, `shadowing`, `speakingTopics`, `readingGenerationService`, + the 3 above) | The same abort + timeout plumbing copy-pasted 9 times; an already-aborted caller signal was ignored. | Fixed `62f4fd9` (`src/lib/fetchWithTimeout.ts`) |
| 4 | Medium | `src/lib/grammarReviewFormat.ts:44` | Review forecast divided by a fixed 86 400 000 ms: across a DST change a card due just after midnight was counted on the previous day. | Fixed `e70db5a` |
| 5 | Medium | `src/lib/webNotifications.ts:62` | Weekly summary scheduled `daysAhead × 24 h` ahead: fired an hour early/late across a DST change. | Fixed `e70db5a` |
| 6 | Low | `dailyGoal.ts`, `dailyPracticeStats.ts` | Duplicated start-of-day helpers; 90-day retention cutoff used fixed-length days. | Fixed `e70db5a` (`src/lib/localDay.ts`) |
| 7 | Medium | `src/lib/setService.ts:121` | Deleting a set was two writes (progress, then set) with the first error swallowed; a failure between them left them inconsistent. | Fixed `9dfac55` — one `writeBatch` |
| 8 | Low | `RenameDialog`, `ConfirmDialog`, `SymbolPickerDialog` | Focus/select-on-open shared an effect with the Escape listener whose deps were `[onCancel]`, so it re-ran whenever the parent re-rendered with a new inline callback (e.g. after a background refetch) — re-selecting the text being typed / moving focus back. | Fixed `fde6ea2` |
| 9 | Low | 14 dialogs / sheets | Each carried its own Escape listener, re-attached on every parent render. | Fixed `fde6ea2` (`src/hooks/useEscapeKey.ts`) |
| 10 | Low | `src/hooks/useFolders.ts` | `useUid` (used by 27 modules) lived in the folders hook file; tests mocked `useFolders` just to fake a uid. | Fixed `0a384df` (`src/hooks/useUid.ts`) |
| 11 | Low | 15 files | 18 exported symbols and one component (`Screen.tsx`) used nowhere. | Removed `b883c62`, `2b0a92f` |
| 12 | Medium | `vite.config.ts` | 1.65 MB entry chunk mixing vendor and app code. | Fixed `b13e416` |
| 13 | Low | `eslint.config.js` / `package.json` | `globals` and `@eslint/js` imported but not declared — worked only via hoisting. | Fixed `231afb0` |
| 14 | Medium | `firestore.rules` | Rules are owner-scoped but do **no field validation** (types, sizes). `customTests/{id}/attempts` can be created under a test id that does not exist. | Not fixed — see below |
| 15 | Medium | `accountDeletionService.ts` | Deleting an account leaves every subcollection (sets, notes, exams…) and Storage images behind. Documented in the file as deliberate iOS parity. | Not fixed — see below |
| 16 | Low | `folderService.deleteFolder` | Deleting/renaming a folder leaves `folderID`/`folderName` on its sets. | Not fixed — see below |
| 17 | Low | `setService.reorderSets`, `folderService.reorderFolders` | `batch.set(..., {merge:true})` on every id: if another device deleted one meanwhile, it is recreated as an `{order}`-only ghost doc. | Not fixed — see below |
| 18 | Low | `src/lib/firestore.ts:10` `tsToMillis` | A missing timestamp reads as `Date.now()`, so such docs reorder on every fetch. | Not fixed (iOS-shared data, behaviour-visible) |
| 19 | Low | `noteImageService.deleteNoteImage` | Never called: removing an image block (or a note) leaves its file in Storage. | Not fixed — see below |
| 20 | Low | `SpeakingInputBar.tsx:77` | Icon-only Send button and the text input have no accessible name. | Not fixed — needs a new string in 30 locales (locale tests reject English copies) |
| 21 | Info | whole repo | `noUncheckedIndexedAccess` would raise 380 errors (115 outside tests). | Not enabled — see below |
| 22 | Info | whole repo | Prettier would reformat 329 files. | Config added, not run — see below |
| 23 | Info | best-effort side writes (`.catch(() => {})`, ~30 sites) | Counters / language prefs / orphan cleanup errors are swallowed silently. All intentional, but there is no logging. | Not changed |
| 24 | Info | `notesCount` | Recomputed from the real count rather than `increment()`; this is self-healing and matches iOS, so left as is. | No change needed |

Checked and fine: no secrets in the bundle (Firebase web config is public by design, the Worker
holds the keys); `.env.local` is git-ignored; external links all carry `rel="noreferrer"`
(implies noopener); no `innerHTML`; every interval and listener has cleanup; no `onSnapshot`
listeners at all (data is fetched with TanStack Query); the streak and `daysUntil` maths were
already DST-safe.

## Fixes and commits

| Commit | Type | What |
|---|---|---|
| `62f4fd9` | fix | Shared `fetchWithTimeout`; timer cleared, listener detached, pre-aborted signal honoured (findings 2, 3) |
| `e70db5a` | fix | `localDay.ts`; DST-correct review forecast, weekly reminder, retention cutoff (4, 5, 6) |
| `9dfac55` | fix | Set + progress deleted in one batch (7) |
| `b883c62` | chore | Removed 18 unused exports (11) |
| `2b0a92f` | chore | Removed unused `Screen` primitive (11) |
| `fde6ea2` | refactor | `useEscapeKey`; focus/select-on-open split out (8, 9) |
| `0a384df` | refactor | `useUid` in its own file (10) |
| `b13e416` | perf | Vendor chunk split (12) |
| `231afb0` | chore | Prettier config, `npm run check`, declared ESLint deps (13) |

New tests: `fetchWithTimeout.test.ts` (5), `localDay.test.ts` (6, run in a DST time zone — the
two regression cases were confirmed to fail on the old code), `useEscapeKey.test.tsx` (2);
`setService` / `cardProgressService` tests updated.

## User-visible bug fixes

These change what a user can observe, but only where the old behaviour was clearly wrong:

1. A slow AI / grammar / translation response is no longer cut off 45 s (20 s) after it started.
2. Grammar review "next 7 days" forecast counts a card on the right day around DST changes.
3. The weekly summary notification fires at the chosen time in the week DST changes.
4. Rename / confirm / icon-picker dialogs no longer re-select text or move focus when the page
   behind them re-renders.

## Not fixed — needs your decision

1. **Lock down the AI Worker (Critical).** Recommended: the web and iOS apps send the Firebase ID
   token (`Authorization: Bearer …`); the Worker verifies it (Google public keys, no Admin SDK
   needed) and rate-limits per uid (Durable Object or KV counter), and restricts CORS to
   `wordaround-site.pages.dev` + localhost. This has to ship in the Worker first: today the Worker
   only allows the `Content-Type` header, so adding `Authorization` from the web app alone would
   break every AI feature via CORS preflight. Order: Worker accepts-but-does-not-require the
   token → both apps send it → Worker requires it.
2. **Firestore rule field validation.** Add type/size checks per collection (e.g. card arrays,
   title length) and `exists()` on the parent test for `customTests/*/attempts`. Must be checked
   against what iOS writes before publishing, since the rules are shared.
3. **Account deletion leaves data behind.** Proper fix is a Cloud Function on `auth.user().onDelete`
   that recursively deletes `users/{uid}` and the Storage prefix. Matters for GDPR.
4. **Folder delete/rename leaves stale folder fields on sets**, and **reorder can resurrect a
   deleted doc**. Both are data-shape decisions shared with iOS; fix in a batch that clears
   `folderID`/`folderName`, and use `update` (with a refetch on failure) for reorders.
5. **Orphaned note images** — call `deleteNoteImage` when an image block or note is removed.
6. **`noUncheckedIndexedAccess`** — worth it, but 380 sites each need a real decision (default vs
   guard), not a blanket `!`. Recommend enabling it per folder over several small PRs, `src/lib` first.
7. **Prettier reformat + import-sort rule** — the config is in place; running `npm run format`
   touches 329 files. Another session was working in this folder during the review, so I did
   not reformat (it would conflict with that work). Recommend one standalone
   `style: prettier` commit when no other branch is open, then adding `prettier --check` and
   `eslint-plugin-simple-import-sort` to `npm run check`.
8. **Speaking input accessible names** (finding 20) — needs "Send" / "Message" strings translated
   into the 30 interface languages.
9. **Large screen files** (`practice.listening.import-audio/-video`, `my-texts.new`,
   `notes.$topicId.$noteId.index`, `MemorizeScreen`, all 585–731 lines) would benefit from being
   split into hooks + sections. Not done here: they are UI-heavy and the risk of a visible change
   outweighs the gain without screen-by-screen manual testing.

## Decisions taken without asking

- Branched from `main` (no `develop` exists).
- Kept `deleteNoteImage` and `unregisterServiceWorker` even though nothing calls them: the first
  is needed for fix 5, the second is a documented manual escape hatch.
- Kept test-only exports (pure functions with their own tests).
- `startOfDay` in `dailyPracticeStats` stays exported as a thin alias so its callers do not move.

## Manual test checklist

Automated: `npm run check` (typecheck + lint + 1190 unit tests + build) passes. Verified in a
browser: the production build boots, routes to sign-in, onboarding loads, all four vendor chunks
load, no console errors. Not verified in a browser (needs a signed-in account):

- [ ] **Auth**: sign up, verify email, sign in (email + Google), sign out, password reset link.
- [ ] **Sets**: create a set with an image card; edit info; edit cards; **delete a set** that has
      study progress, then reopen the list (set gone, no error).
- [ ] **Flashcards + progress**: study a few cards, leave the page, come back — progress kept.
- [ ] **Folders**: create, rename (Rename dialog: type, wait for a refetch, text not re-selected),
      reorder, delete (confirm dialog: Escape cancels, focus on Cancel).
- [ ] **Reading**: my texts (add from Wikipedia), from sets, speed, story.
- [ ] **Speaking**: conversation (topic generation), free, debate, picture, shadowing, pronunciation.
- [ ] **Listening**: from text, import audio/video (transcription), saved.
- [ ] **Writing**: essays (generate topic, grammar check, translate/synonym helpers), write words.
- [ ] **Notes**: topics, notes, quick note / quick mistake sheets (Escape closes), quizzes, review
      session + 7-day forecast.
- [ ] **Exams**: official exam page, own test create/edit/take/results.
- [ ] **Profile**: edit profile (Escape closes, not while saving), appearance, language switch,
      notifications (weekly summary time), delete-account dialog (Escape blocked while deleting).
- [ ] Every modal: Escape closes it, clicking the backdrop closes it.
