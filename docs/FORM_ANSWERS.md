# Round 3 submission form: copy-paste answers

Short versions of [`SUBMISSION.md`](SUBMISSION.md), one box per form field. Each box is plain text of 1,500 characters or fewer. On GitHub, the copy button is at the top right of each box.

## Final working project link

```text
https://briefready-theta-rosy.vercel.app
```

## Final source-code repository

```text
https://github.com/MG782469/Briefready
```

## Final product PDF

Upload `docs/BriefReady_Round3_Product.pdf`, or paste this link:

```text
https://github.com/MG782469/Briefready/blob/main/docs/BriefReady_Round3_Product.pdf
```

## Complete list of features

```text
BriefReady turns a vague client request into a quote-ready brief; every line has a receipt: the client's exact words.

1. Paste a request in English, Hinglish, Hindi, Marathi or Tamil, or load one of 4 samples. No sign-in.
2. Every decision is Confirmed (client's exact words), Unclear (vague, conditional, old project or conflict, with the reason) or Missing.
3. Readiness verdict: Ready / Not ready to quote, with the critical areas still open.
4. Evidence Inspector: tap a brief line to see the client's words and every check it passed.
5. Editable brief (Deliverables / Decide with client / Out of scope); copy or download as Markdown.
6. Up to 7 ranked, editable questions with options, for WhatsApp or email.
7. Client Reply Loop 2.0: a changed answer becomes an update card with both quotes; one-click Apply or Undo; versions with diffs.
8. Questions in the client's own language and script; the brief stays in English.
9. Scope Lock: the client signs off each line on a phone (optionally behind a PIN) and replies with a short code; agreed lines are locked; later requests are labelled in scope, out of scope or unclear.
10. "Agreed with the client elsewhere?": settle an open decision agreed on a call or in a meeting, marked "confirmed by you".
11. Rules-only mode, and an in-browser fallback when the AI or server is down.
12. Privacy: no account, no database; phone, email and UPI masked before any AI call.
13. Opt-in history, a phone layout, and /diagnostics with measured results.
```

## Technical architecture and implementation summary

```text
Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, hosted on Vercel. The engine (src/lib/engine) is plain TypeScript, so it runs on the server and, as a fallback, in the browser.

Pipeline: mask personal data > Gemini (gemini-3.1-flash-lite, JSON mode, temperature 0, with a fallback chain and a circuit breaker) proposes requirements > the Evidence Gate checks each one (schema, exact quote, entity binding, negation, must/optional, past context, prompt-injection fence, vagueness, conflicts, batched verification) > decision map > readiness > ranked questions > brief. The AI only proposes; code decides what may be Confirmed. At most 3 AI calls and a 15 s deadline.

Round 3 modules: ledger.ts (change cues > update proposals > apply), versions.ts (diffs, and merges that keep your edits), i18n.ts (language detection and fixed translations), text.ts (letter-exact quote matching in any script), scope.ts (Scope Lock: the brief is compressed into the part of the link after #, which browsers never send to a server; the reply code is a fingerprint of the brief plus the answers).

Storage: none on the server; sessionStorage, opt-in IndexedDB, and the link after #. Validation with zod. CI on GitHub Actions.
```

## Improvements completed after Round 2 (including the three we named)

```text
All three improvements promised in Round 2 are delivered and live:

1. Client Reply Loop 2.0: a changed answer ("Actually make it 3 pages") becomes an update card with both quotes; one-click Apply or Undo; versions v1 > v2 > v3 with diffs. On 20 new reply threads with the live AI: precision 100%, recall 92.9%, 0 silent overwrites, 6 of 6 traps clean.

2. Hindi (Devanagari), Marathi and Tamil: rules for negation, vague words, numbers, money and dates; letter-exact quotes; questions in the client's language and script. On 30 new cases with the live AI: precision 94.6%, recall 92.1%, 0 unsupported claims. This is below our 97% English floor and is reported as measured.

3. Scope Lock: a sign-off link and PDF, optionally locked with a PIN; the client answers Yes or Change on a phone with no account; a reply code locks the agreed lines; later messages are labelled in scope, out of scope or unclear. No database: the brief lives in the link after #.

Also: a rules-only fallback in the browser when the server fails; Unicode-safe quote matching; mobile and accessibility fixes; a silent-overwrite bug found by the live recordings and fixed; fixes from the live check and the usability test (notes reach the client's PDF, a "tap" hint on phones, the page list settles from "that's the full list", "Agreed with the client elsewhere?", a clearer start screen). All work was merged by pull requests after CI passed.
```

## Testing details

```text
Automated (GitHub Actions on every push): type-check, lint, 230 Vitest tests (unit, property-based, metamorphic, fault injection, lifecycle, dataset replays), the benchmark replay, the build, and 15 Playwright flows on desktop and Pixel 7 (25 runs pass, 5 are desktop-only).

Benchmark: 60 labelled requests (194 claims) with recorded live AI output: precision 98.5%, recall 92.3%, Missing recall 100%, 0 unsupported. Held-out 18: precision 94.0%, below the 97% floor. Blind tests on real client messages (labels written before each run): set 1 scored 83.3% precision, 73.9% recall and found bugs, fixed with tests; re-measured on 10 new messages: 95.2% precision, 85.0% recall.

Round 3 sets with the live AI: 20 reply threads (precision 100%, recall 92.9%, 0 silent overwrites) and 30 Hindi, Marathi and Tamil cases (94.6%, 92.1%). 30 of the 50 labels were checked by hand; the 20 Marathi and Tamil cases wait for a native speaker.

Robustness: empty and too-long input, refresh, double clicks, broken links, network off, server error 500, hanging requests, phones 320 to 412 px wide.

Live check on production with the real AI: 21 of 21 checks passed, 0 console errors.

Usability: 5 people in two rounds on the live site. Round 1: 3 freelancers, 10 tasks each: 27 of 30 done without help, 3 with a hint, 0 failed; mean ratings 4.0, 4.0, 4.0 and 3.7 out of 5. Their 4 findings led to 5 fixes. Round 2: 2 new testers re-tested those fixes: 7 of 8 done without help, 1 with a hint, rated 5 and 4.
```

## Product roadmap and future development plan

```text
Next 2 weeks: a larger blind set (30+ real client messages); native-speaker review of Marathi and Tamil; fix the wrong-decision errors the Round 3 recordings found, measured on new cases; test with 5 more freelancers on their own client chats; make each open area in the verdict jump to its card, and show what is already covered next to the questions.

1 to 2 months: more project types (mobile app, logo and branding, social media) as new decision schemas; Telugu, Bengali, Gujarati and Kannada.

3 months: a quote builder: a price range per confirmed line, the locked scope as the contract annex, and change requests priced as add-ons.

Later: WhatsApp Business inbox import (with the client's consent) and a team mode for small agencies, still with no server-side storage of client text by default.
```

## Team-member contributions

```text
Manas Girdhar (team leader, solo): the product idea and the Round 1 plan; scope and priorities; reviewing and merging every Round 3 pull request; deployment on Vercel; testing on real devices; running the usability tests (5 people, two rounds); checking 30 of the 50 new test labels by hand.

AI coding assistant: an AI coding assistant wrote most of the Round 3 code, tests, datasets and documentation on branches inside the event window, merged by pull request after CI passed. This is disclosed in the README.
```

## Changes from the original plan

```text
- Questions use fixed translations stored in the code, not an AI call: the same wording every time, no extra cost or delay, and nothing extra leaves the browser.
- "PDF of the brief" is the browser's print-to-PDF on a print layout: no PDF library or server, and it works on a phone.
- Scope Lock accepts both the client's WhatsApp message and the short reply code on its own.
- An update needs a change word ("actually", "make it", "की जगह"); a plain second answer stays a question for the client, so nothing is overwritten silently.
- Added a rules-only fallback in the browser, found during the robustness pass.

All three promised improvements were delivered; the remaining gaps are listed under Known limitations in the README.
```
