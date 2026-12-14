# BriefReady: Round 3 final submission (CodeAstra India 2026)

Team InnoVerse · Manas Girdhar (team leader, solo)

| Submission item | Where |
|---|---|
| Final working project link | https://briefready-theta-rosy.vercel.app (benchmark: [/diagnostics](https://briefready-theta-rosy.vercel.app/diagnostics)) |
| Final source-code repository | https://github.com/MG782469/Briefready |
| Final product PDF | `docs/BriefReady_Round3_Product.pdf` in the repository |
| Complete list of features | [Section 1](#1-complete-feature-list) |
| Technical architecture and implementation summary | [Section 4](#4-technical-architecture-and-implementation) |
| Improvements after Round 2, including the three named | [Section 2](#2-the-three-improvements-promised-in-round-2) and [Section 3](#3-other-improvements-after-round-2) |
| Testing details | [Section 5](#5-testing-details) |
| Product roadmap and future plan | [Section 8](#8-roadmap-and-future-development) |

The Round 2 write-up is kept unchanged in [`SUBMISSION_ROUND2.md`](SUBMISSION_ROUND2.md).

---

## 1. Complete feature list

### The main journey (no sign-in, no setup)

1. **Paste a client request** in English, Hinglish, Hindi, Marathi or Tamil, or load one of 4 samples.
2. **Every decision gets one label.**
   - **Confirmed:** backed by the client's exact words.
   - **Unclear:** vague, a preference, conditional, an old project, an example or a conflict, and the app says which.
   - **Missing:** the client never mentioned it.
   - **Not analysed:** shown instead of Missing when the AI check could not run.
3. **Readiness verdict:** Ready / Not ready to quote, with coverage, clarity and the critical decisions still open.
   - New in Round 3: **Agreed with the client elsewhere?** on the Review card of an open critical decision. Pick how it was agreed (call, meeting, voice note, other chat) and write what was agreed. The brief line is marked *confirmed by you* with the date, its question is dropped, and the verdict counts it apart: "1 confirmed by you, not in the client's messages". **Undo** puts everything back.
4. **Evidence Lens and Inspector.** The client's words stay on screen, read-only. Hover a brief line to light up its words; click to see the receipt (message, character offsets) and every check it passed or failed.
5. **Editable brief** with three sections: Deliverables, Decide with client and Out of scope.
   - Each line shows where it came from: *client said*, *wording edited by you*, *added by you*, *confirmed by you* or *applied by you*.
   - Copy as Markdown or plain text, or download `.md`.
6. **Up to 7 ranked questions** with answer options. You can edit, reorder, delete or add questions. Copy them for WhatsApp or email, and preview exactly what the client will see.
7. **Gap cards** for vague words ("jaldi", "premium look", "Zomato jaisa", "छान", "சிம்பிள்"): the possible readings, labelled *not facts*.

### New in Round 3

8. **Client Reply Loop 2.0** (Improvement 1).
   - Paste the client's reply. An explicit change ("Actually make it 3 pages", "uski jagah", "की जगह", "ऐवजी", "பதிலாக") becomes an **update card** showing the old quote and the new quote side by side.
   - **Apply** it in one click, or **Undo**. Nothing changes until you apply it.
   - A plain second answer with no change word stays a conflict to ask the client about.
   - A reply that closes the page list ("Yes, that's the full list", "Haan bas yahi pages", "हाँ, बस इतने ही पेज") settles *Pages*, with that sentence as the receipt. A question ("Is that the full list?") or "That's not the full list" does not.
9. **Brief versions.** v1 → v2 → v3, each with a diff (added / changed / removed) and the client message that caused it. Your own edits and added lines survive every re-check.
10. **Five client languages** (Improvement 2).
    - The rules read Hindi (Devanagari), Marathi and Tamil:
      - negation, vagueness, must / optional and old-site references
      - Indic digits, हज़ार / लाख / करोड़ / ஆயிரம் / லட்சம், and month names
      - page names and page counts
      - payments, bookings and orders
    - Quotes in these scripts are matched letter by letter, so they are exact.
11. **Questions in the client's language and script.**
    - The app detects the client's language, and the **Send in** picker starts there: English, Hinglish (Latin script), हिन्दी, मराठी or தமிழ்.
    - The client's own vague words are quoted back as written.
    - The brief stays in English, and each line's receipt is the client's original-language quote.
12. **Scope Lock** (Improvement 3).
    - **Create a sign-off link** (and a PDF) of the brief; every line shows the client's own words.
    - The client opens the link on a phone with no account, ticks **Yes** or **Change** (with a note) on each line, and sends the answer on WhatsApp. The answer ends with a short **reply code**, for example `BR-k3x9q2-YYC`.
    - Paste the reply (or just the code). The app checks it belongs to this exact version of the brief, shows each answer, and **locks the agreed lines**. Lines marked Change become change requests, with the client's note.
    - From then on, every new client message is labelled **in scope**, **out of scope (change request)** or **unclear**, quoting both the locked line and the new request. One click copies a polite change-request message.
    - **Optional PIN:** lock the link with a PIN that you send separately. The brief in the link is then encrypted in the browser; the client's page asks for the PIN and shows nothing if it is wrong. The reply code works the same.

### Reliability, privacy and the judges' view

13. **Rules-only mode** (a toggle, or automatic when the AI is unavailable). New in Round 3: if the server cannot be reached, fails or takes over 30 s, the same rules run **in the browser**, so a result still appears, labelled as rules-only.
14. **Privacy.**
    - No account and no database. Request text is never logged.
    - Phone numbers, emails and UPI IDs are masked before any AI call.
    - The AI provider is named, with its data policy.
    - Scope Lock keeps the brief in the part of the link after `#`, which browsers never send to a server.
15. **Opt-in history** in this browser only (IndexedDB), versioned per conversation. It is off by default; turning it off deletes it.
16. **Mobile layout.**
    - A *Client's words / Analysis* switch and a sticky *Copy questions / Copy brief* bar.
    - The client sign-off page is built for phones.
    - Checked at 320, 360, 390 and 412 px wide.
17. **/diagnostics** shows:
    - measured precision, recall, abstention and Missing recall, with the ablation
    - held-out vs tuning results, by category and by language
    - **reply-thread update detection**
    - **Hindi / Marathi / Tamil precision and recall**
    - every remaining error
    - this server's live latency

## 2. The three improvements promised in Round 2

Each promise is quoted from the Round 2 submission, followed by what was delivered and what was measured. Where something is not finished, it says so.

### Improvement 1: Client Reply Loop 2.0

| Promised | Delivered | Try it |
|---|---|---|
| Detect explicit change cues in English and Hinglish ("actually", "make it", "uski jagah", "nahi, ...") | Done. The change-cue lexicon covers English and Hinglish, and now Hindi, Marathi and Tamil too (`lexicon.ts`, `ledger.ts`). A reply with no cue word stays a conflict, by design. | Trap sample → *Client replied?* → *Use sample reply* |
| Propose the update with both quotes side by side; one click applies it | Done. The update card shows *m1 said* / *m2 says* with both quotes. **Apply update** / **Undo**. It is never applied silently. | *Review* tab |
| Brief versions v1 → v2 → v3, each with a diff and the client message that caused it | Done. Each version records what was added, changed and removed, and the message that caused it. Versions survive a reload and go into history. | *Versions* tab |
| 20 new reply threads in the golden set; update-detection precision and recall at `/diagnostics` | Done: 20 threads (`eval/threads.ts`), with 14 labelled changes and 6 traps. See the measured table below. | `/diagnostics#updates` |

**Measured (`npm run eval`):**

| System | Threads | Precision | Recall | Silent overwrites | Traps clean |
|---|---:|---:|---:|---:|---:|
| Full system, all threads (recorded live) | 20 | 100% | 92.9% | 0 | 6 of 6 |
| Full system, held-out | 6 | 100% | 100% | 0 | 2 of 2 |
| Rules only, all threads | 20 | 100% | 64.3% | 0 | 6 of 6 |
| Rules only, held-out | 6 | 100% | 75.0% | 0 | 2 of 2 |

All 13 proposed updates apply correctly in one click. Live `gemini-3.1-flash-lite` output was recorded for all 20 threads on 14 Dec 2026.

**Found by the recording run, and fixed:** with the live model, 6 of the 14 changes were confirmed without an update card (recall 50%). The model had settled the change itself: it left the earlier answer out, or labelled it "excluded" or "past" with nothing in the text saying so. The Gate now reads that earlier quote as the client wrote it, so the two answers become a conflict and the ledger proposes the update, or asks the client when there is no change cue. Four new tests cover it, and the golden-set numbers did not change.

**Not finished:** one change in 14 is missed (th-14): the model filed *"please add the blog after all"* under the wrong decision.

### Improvement 2: Hindi (Devanagari), Marathi and Tamil

| Promised | Delivered |
|---|---|
| Extend the evidence rules (negation, vagueness, modality, past context) and date / number parsing to these languages and scripts | Done (`lexicon.ts`, `normalize.ts`, `rules.ts`, `gate.ts`). Every Devanagari entry accepts both nukta spellings (ज़ and ज + ़). The Gate's fast paths (page counts, named pages, explicit dates) now read Indic page names and deadline words; before, they were English-only. |
| Exact-span matching and offsets that work in these scripts (from the Round 2 plan) | Done (`text.ts`). Matching works on whole letters (a consonant with its vowel signs), so a quote never ends inside a letter. NFC and decomposed forms, Tamil joiners and curly quotes all match, and offsets always point at the client's exact characters. Property tests cover this. |
| 10 golden cases per language; precision and recall per language | Done: 30 cases (`eval/multilingual.ts`) covering explicit, vague, negation, optional, past-context and conflict requests, 3 held out per language. See the measured table below. |
| Client questions in the client's own language and script (Hinglish in, Hinglish out); the brief stays English with the original-language quote as the receipt | Done. Language detection (`i18n.ts`) and fixed translations of every question and option in Hinglish, Hindi, Marathi and Tamil, plus the WhatsApp / email wrappers. The client's own words are quoted as written. A **Send in** picker lets you change the language; your edits in one language do not touch the others. |

**Measured** (live `gemini-3.1-flash-lite` output recorded for all 30 cases on 14 Dec 2026, replayed by `npm run eval`):

| | Claims | Full system: precision | Full system: recall | Rules only: precision | Rules only: recall |
|---|---:|---:|---:|---:|---:|
| All 30 | 89 | 94.6% | 92.1% | 100% | 30.3% |
| Held-out 9 | 33 | 87.9% | 84.8% | 100% | 15.2% |
| Hindi | 30 | 90.9% | 90.0% | 100% | 26.7% |
| Marathi | 32 | 96.8% | 93.8% | 100% | 34.4% |
| Tamil | 27 | 96.4% | 92.6% | 100% | 29.6% |

Full system: 0 unsupported claims, Missing recall 100%, abstention 2.2%. All 5 wrong Confirmed lines are a correct quote filed under the wrong decision, for example *"ब्लॉग नको"* (no blog) filed as *who writes the blog*. This is below the 97% floor of the English / Hinglish set, and it is reported as measured.

The two Devanagari reply threads went from 0% to 100% rules-only recall.

**Honesty notes:**
- The rules for these languages were written in the same work session as the cases, so these rules-only numbers are not a blind test; the held-out row is the fairer read.
- The 30 cases and all translations were drafted with an AI coding assistant. The labels of the 10 Hindi cases have been checked by hand against the client's text; the Marathi and Tamil text has **not** been reviewed by a native speaker.
- The fixes for the wrong-decision errors above have not been made: tuning on these 30 cases would turn them into a training set. They are measured on new cases first (roadmap).

### Improvement 3: Scope Lock

| Promised | Delivered |
|---|---|
| Share a read-only link and PDF of the brief; every line shows the client's quote | Done. *Brief* tab → **Scope Lock** → *Create sign-off link*, then *Copy*, *Send on WhatsApp*, *Preview* or *PDF* (print layout). Each line shows "You said: …". |
| The client marks each line yes / change on their phone, with no account | Done. `/scope#…` is a phone-first page with *Yes, right* / *Change* and a note on each line, plus *Everything is right*. The answers survive a refresh. |
| Answers come back as a short code or WhatsApp message, so no database is needed | Done. The WhatsApp message lists every line with ✅ or ✏️ and ends with `Reply code: BR-<fingerprint>-<answers>`. The code alone is enough. A code for a different version of the brief is refused with a reason. |
| The acknowledged version becomes the locked scope | Done. Only the lines the client answered *Yes* are locked. *Change* lines become change requests with the client's note. Unlocking takes two steps. |
| Later messages ("ek page aur add kar do") labelled in scope / out of scope / unclear, with quotes from both | Done (`checkScope`). For example, "Ek page aur add kar do" against a locked "5 pages" is out of scope. A repeated locked line is in scope. A decision that was still open at sign-off is unclear. Each finding quotes the locked line and the new request, and offers a ready-to-send change-request message. |

**How "no database" stays true:** the whole brief is compressed into the part of the link after `#`, and browsers do not send that part to any server. The sign-off page decodes it in the browser. Anyone can check this in the network tab.

## 3. Other improvements after Round 2

- **No dead ends when the server fails.** No connection, a server error, a rate limit or a 30 s timeout now gives a rules-only result worked out in the browser. Before, it gave an error, or a spinner until the timeout.
- **Quote matching in any script.** Matching works on whole letters, in any Unicode form (see Improvement 2). It also fixed a Round 2 risk where a decomposed ज़ made a correct quote "not found".
- **"Rs 20,000" is no longer split at the comma** into a clause ending at "Rs 20" in rules mode.
- **"Ek page aur" is no longer read as a page count of 1.**
- **Mobile:** the result tabs no longer make the page 8 px wider than a phone screen, which also blocked taps. Toasts no longer cover the sticky copy bar.
- **Accessibility:** buttons' accessible names match their visible text. Language pickers are radio groups with `lang` set on each script. The client page's "Everything is right" no longer overwrites a line the client already marked *Change*.
- **Documentation:**
  - The README's "currently 0 of 60 reviewed" was wrong; it now says 60 of 60, as `/diagnostics` shows.
  - New sections: run steps with the Node version, Known limitations, Roadmap, and disclosures for the Round 3 work.
- **Fixes from the live check and the usability test:** English page names for pages the live model read in Indic scripts; no sideways scroll on the landing page; the freelancer's notes on the client's sign-off page and PDF; a "tap" hint on touch screens. See section 5.
- **Second round of fixes from the usability test:** a client reply that closes the page list now settles it; **Agreed with the client elsewhere?** settles an open critical decision from its Review card in one step, counted apart in the verdict; the start screen marks the paste box *Start here* and the example *Read-only*. See section 5.
- **Scope Lock PIN (from the known limitations):** a sign-off link can now be locked with a PIN, so the brief is no longer readable by anyone who only has the link. See section 9.
- **Found by recording the Round 3 sets with the live model:** a client's change could skip the update card when the model settled it by itself. Fixed in the Gate (see Improvement 1).
- **Commit history:** Round 3 is in small commits, one per feature or fix, on branches merged into `main` by pull requests (#1 to #8), each after CI passed.

## 4. Technical architecture and implementation

| Area | Choice |
|---|---|
| App | Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS v4 |
| Engine | `src/lib/engine/`: pure TypeScript with no framework, so it runs on the server and, for the fallback, in the browser |
| LLM | Provider adapter: Google Gemini by default (`gemini-3.1-flash-lite` with a fallback chain and a circuit breaker); Groq, OpenAI or Anthropic by environment variable; JSON mode, temperature 0 |
| Validation | zod for API input, every LLM candidate and every Scope Lock document |
| Storage | None on the server. Session state lives in `sessionStorage`; opt-in history in IndexedDB; Scope Lock in the URL after `#` |
| Tests | Vitest (unit, property-based with fast-check, metamorphic, fault injection with MSW, lifecycle, dataset replays) and Playwright (desktop + Pixel 7) |
| CI | GitHub Actions: type-check, lint, tests, benchmark replay, build, E2E |
| Hosting | Vercel; the API key is a server-only environment variable |

**Pipeline** (`pipeline.ts`), unchanged in shape since Round 2:
1. Mask PII.
2. LLM proposes candidates.
3. **Evidence Gate** V1–V8: schema, exact span, entity binding, polarity, modality, context, injection fence and vagueness.
4. Recovery pass.
5. V7 conflicts.
6. V9 batched verification.
7. Decision map → readiness → ranked questions → brief.
8. At most 3 AI calls and a 15 s deadline.

The LLM only proposes; code decides what may be Confirmed.

**Round 3 modules**

| Module | What it does |
|---|---|
| `ledger.ts` | Finds change cues between messages and builds `UpdateProposal`s (old record, new record, cue, both quotes). `applyUpdates` is a pure function. An update can be applied only if the new record passed the Gate (V9 included); otherwise the card says why and suggests asking the client. |
| `versions.ts` | Snapshots, diffs and the merge that keeps the freelancer's edits, added lines, deletions and chosen question language across re-checks. |
| `i18n.ts` | Language detection by script and marker words. Fixed translations, so the same question always reads the same way and nothing is sent to an AI to translate. |
| `scope.ts` | How Scope Lock works:<br>• A `ScopeDoc` holds numbered lines with the claim and the client's quote, plus the open points.<br>• It is validated with zod, compressed with `deflate-raw` (CompressionStream) and base64url-encoded into `#d=…`.<br>• An FNV-1a fingerprint of the exact text makes the reply code: `BR-<fingerprint>-<Y/C per line>`.<br>• `decodeScope` never throws; it checks size and line numbering.<br>• `lockScope` keeps the *Yes* lines.<br>• `checkScope` labels every record with evidence in a message sent after the lock. |
| `text.ts` | Letter-aware exact-span location: NFC, both nukta forms, zero-width joiners, and clean letter boundaries. |
| `ScopeView.tsx`, `/scope` | The client's sign-off page. `noindex`, `no-referrer`, everything rendered as text. |

## 5. Testing details

**Automated** (all run in CI on every push):

| Suite | Count | What it proves |
|---|---:|---|
| Vitest | 230 passing | Includes the full-system checks on the 20 recorded threads, the 30 recorded multilingual cases and the 10 blind real-client messages |
| Playwright E2E | 15 flows × desktop and Pixel 7 (25 runs pass, 5 are desktop-only) | Full journeys, below |

Round 3 suites:
- `ledger` / `threads`:
  - update proposals, apply and undo
  - zero silent overwrites, rules-only and on the 20 recorded live threads
  - the model leaving out or mislabelling an earlier answer still gives an update card
  - traps stay clean
  - rules-only update precision floor of 100%
- `versions`: diffs, and merges that keep edits.
- `unicode` (property tests): any returned span is an exact slice on clean letter boundaries, in any Unicode form; masking never shifts offsets.
- `multilingual`: negation, modality, vagueness, cues, numbers, money, dates, page counts and page names in Hindi, Marathi and Tamil.
- `multilingual-eval` floors: rules-only precision 100% and 0 unsupported; recall ≥ 30% overall and ≥ 25% in each language. Full system on the recorded cases: 0 unsupported and precision ≥ 90%.
- `i18n`:
  - language detection
  - every question has all four translations in the right script
  - Hinglish in, Hinglish out
- `scope`:
  - link round trip, and broken or edited links
  - reply parsing, and codes for a different brief
  - lock, and in / out / unclear labels
  - property round trip
  - XSS rendered as text
- `lifecycle`: the browser fallback is not discarded after a timeout.
- `ledger` (page list): the client's "that's the full list" reply settles *Pages* in English, Hinglish and Hindi; a question, "not the full list", "that's all for now" or a closing sentence sent before the pages does not.
- `scope` (PIN): the right PIN gives the same brief and reply code; a wrong or empty PIN, a cut or changed link and a PIN under 6 characters are refused; the PIN is never in the link or the WhatsApp message.
- `attest`: *Agreed elsewhere* closes the decision and drops its question; Undo restores both; an empty note is refused; it survives a client reply; it never raises Clarity.

The Round 2 golden-set floors are unchanged and still pass: precision ≥ 97%, recall ≥ 88%, Missing recall ≥ 98%, unsupported 0.

E2E journeys:
1. Paste → review → edit → reply → **apply update** → versions → reload → `.md` export.
2. **Scope Lock** with the client on a separate phone context: sign-off, refresh, wrong code refused, lock, then a later message labelled out of scope, also after a reload.
3. A *Change* line stays out of the lock, with the client's note.
4. Broken sign-off links.
5. **Agreed elsewhere:** close *Pages* from its Review card; the verdict shows it as yours; Undo.
6. **Scope Lock with a PIN:** a wrong PIN shows nothing, the right PIN opens the scope, and the sign-off locks as usual.
5. **A Hindi request:** questions in Hindi, switching to English and Tamil, a Tamil edit not touching English, and the language kept after a reload.
6. No connection / server error → rules-only result in the browser.
7. `/diagnostics` shows the reply-thread and multilingual sections.
8. Rules-only privacy, the inspector, questions and the too-long input.

**Manual robustness pass** (Round 3, on the production build; what a judge might try):

| Tried | Result |
|---|---|
| Empty or whitespace-only input | *Build the brief* stays disabled |
| Emoji / nonsense only | Partial rules-only analysis, no crash |
| Double-click *Build*, *Add reply*, *Apply update*, *Check reply*, *Lock scope* | One analysis, one version, one lock |
| Refresh after a result, after applying an update, after locking | Everything restored from the session |
| Empty reply | *Add reply* disabled |
| Garbage reply code, or a code for another version | Clear message saying what is wrong |
| `/scope` with no hash, an empty hash, cut or edited data, HTML in the data | "This link is incomplete" (or the text is shown as text), never a crash |
| Network off, server 500, request hanging | Rules-only result in the browser, with a toast saying why |
| Phones 320 / 360 / 390 / 412 px | No horizontal scroll on any tab, Scope Lock panel or client page; the landing page was 4 px too wide until the live-check fix below |
| Browser console during all of the above | No errors |

**Live check on production (14 Dec 2026, real AI).** A script drove the deployed site in Chromium, desktop and phone. All 21 checks passed, with no console errors:

| Checked on the live site | Result |
|---|---|
| Empty input; trap sample → review | Build disabled on empty input; review shown, with the live model |
| Client reply → update card → *Apply* → *Versions* | v2 with the change |
| Scope Lock: link → client signs off on a phone → wrong code → right code → lock | Wrong code refused; scope locked |
| *"Ek page aur add kar do, testimonials ke liye."* after the lock | *Out of scope · change request: Testimonials page*, with both quotes |
| The client changes the deadline ("Scratch that…") and drops a feature ("On second thought, drop the online payments") | Update card with both quotes each time; the brief changed only after *Apply* |
| The freelancer's note under *To be confirmed*; the hint on a phone | Note on the client's page and in its PDF; phones say "Tap a brief item" |
| Refresh | Everything restored |
| The start screen; a typed request, then *"Yes, that's the full list."*; *Agreed with the client elsewhere?* on the Pages card | *Start here* and *Read-only* shown; Pages settled by the client, with that sentence as the receipt; Pages marked *(you)* in the verdict, and Undo works |
| Hindi, Marathi and Tamil requests through the live model | Brief in English with the client's words as receipts; questions in the client's language |
| Broken `/scope` link; `/diagnostics` | Clear message; Round 3 sections and review counts shown |

The first run found two problems, fixed the same night and re-checked on production:
- Page names read by the live model in Hindi, Marathi or Tamil showed in the brief as "होम page". The Gate now files them under the English name; the quote is unchanged.
- The landing page was 4 px wider than a phone screen.

**Usability test with 5 users in two rounds (14 Dec 2026).**
- **Round 1, who:** a freelance web developer, a designer, and a student freelancer, each with 1.5 to 2 years of client work. They used the live site on desktop and phone, with no help.
- **Tasks:** 27 of 30 were done without help and 3 needed a hint. None failed.
- **Ratings (mean, out of 5):** trust 4.0, questions 4.0, understanding 4.0, would use 3.7.
- **What changed because of it:**
  - All 3 added their own note to the brief and did not find it in the sign-off PDF. Notes now reach the client page and its PDF.
  - 2 of 3 said "hover" does not fit phones. Touch screens now say "tap".
  - 2 of 3 found that a named page list stays Unclear until the client confirms it is complete. It still needs the client's words or yours, but a reply like "that's the full list" now settles it, and *Agreed with the client elsewhere?* settles it in one step, marked as yours.
  - 1 of 3 found the paste box and the example looked like two ways in. The paste box is now marked *Start here* and the example *Read-only*.
- **Round 2, re-test of the fixes:** 2 new people (a freelance developer and a UI/UX designer) tried only the parts that changed: the start screen, the "full list" reply, *Agreed with the client elsewhere?* and the Scope Lock PIN. 7 of 8 tasks were done without help and 1 needed a hint; none failed. They rated the new parts 5 and 4 out of 5.
  - Two smaller findings are recorded, not fixed: the questions do not show what is already covered, and finding where to record an off-chat agreement takes a scan of the Review cards. Both are on the roadmap.
- **Details:** [`USER_TEST.md`](USER_TEST.md).

## 6. Measured results: golden set (Round 2 benchmark, unchanged)

60 labelled requests, 194 claims, live `gemini-3.1-flash-lite` output recorded once and replayed (`npm run eval`).

| System | Precision | Recall | Abstention | Missing recall | Unsupported |
|---|---:|---:|---:|---:|---:|
| A · plain LLM | 82.5% | 92.8% | 0% | n/a | 1 |
| B · + exact-quote check | 83.7% | 94.3% | 0% | n/a | 0 |
| **C · BriefReady** | **98.5%** | **92.3%** | **3.1%** | **100%** | **0** |
| R · rules only | 100% | 18.0% | 82.0% | 0% (by design) | 0 |

- Held-out (18 briefs, never tuned on): precision 94.0%, recall 83.0%. This is below the 97% floor that holds on the full set, and is reported as it is.
- **Blind test on 10 real client messages** (from the team leader's client chats, anonymised; labels committed before the first run): the first run, the blind number, was **precision 83.3%, recall 73.9%**, 0 unsupported. It found 5 bugs ("about 6-7 pages" read as an About page and as a deadline; "next month" read as a firm deadline; "maybe 12-15k" read as a firm budget; "table booking rehne do" not read as a drop). All 5 are fixed with tests; after the fixes (no longer blind) precision is 100%, recall 73.9%, and no other benchmark number moved. A live re-run of one message (the AI answers differently each time) showed 3 more errors ("6 pages" from "6-7 pages", an About page from the rules backup, "let me know timeline" as a deadline), also fixed with tests.
- **Re-measured on 10 new real client messages** (blind set 2, supplied after the fixes were merged; labels committed before the run; nothing changed between the run and this report): **precision 95.2%, recall 85.0%**, 0 unsupported, Missing recall 100%. Two wrong lines are left as measured: "order whatsapp pe hi lenge" filed as a delivery option, and "formal, minimal" confirmed as a design style.
- The Round 3 rule changes raised rules-only recall from 16.5% to 18.0%, at the same 100% precision. The full-system numbers did not move.

## 7. Changes from the plan, and why

| Plan | Now | Why |
|---|---|---|
| Questions translated (method not specified) | Fixed translations stored in the code; no AI call to translate | The same question always reads the same; no extra call, quota or latency; nothing extra leaves the browser |
| "PDF of the brief" | The browser's print-to-PDF on a print layout | No PDF library or server; works offline on a phone |
| Short code *or* WhatsApp message | Both: the WhatsApp text ends with the code, and the code alone is accepted | Clients forward messages; freelancers may only copy the code |
| Every reply re-checks everything | Updates need a change cue; a plain second answer stays a conflict | Never overwrite silently; a wrong overwrite would break "every line has a receipt" |
| — | Browser-side rules fallback | Found in the robustness pass: an unreachable server ended in an error |

## 8. Roadmap and future development

| When | What | Why |
|---|---|---|
| Next 2 weeks | A larger blind set (30+ real client messages) and fixes for the 2 errors blind set 2 found; native-speaker review of Marathi and Tamil; fix the wrong-decision errors the Round 3 recordings found, measured on new cases; test with 5 more freelancers on their own client chats; make each open area in the verdict jump to its card, and show what is already covered next to the questions | Every number on `/diagnostics` is now a full-system number; next, every label reviewed by a person and a blind test set; 5 testers is a small sample, and the last two items are the Round 2 usability findings |
| 1–2 months | New project types (mobile app, logo / branding, social media) as new decision schemas; Telugu, Bengali, Gujarati, Kannada | The Gate is generic; only `schema.ts` entries and lexicons are new. Most freelance work in India is not only websites. |
| 3 months | Quote builder: a price range per confirmed line, with the locked scope as the contract annex; change requests priced as add-ons | The locked scope already says what is in and out; the price is the next question |
| Later | WhatsApp Business inbox import (with consent); team mode for small agencies with shared history, still with no server-side storage of client text by default | Fewer copy-paste steps without giving up the privacy promise |

## 9. Privacy, security and accessibility

- **Privacy:**
  - No account and no database. Request text is never logged.
  - Phone numbers, emails and UPI IDs are masked before any AI call; names and addresses are not.
  - On Google's free tier, submitted text may be used to improve Google products. The app says so and links the policy.
  - Rules-only mode keeps text off every AI service.
- **Scope Lock:**
  - The brief is only in the `#` part of the link, never sent to a server.
  - Without a PIN, anyone with the link can read that brief. With a PIN, it is encrypted in the link (AES-GCM; key from the PIN by PBKDF2-SHA-256, 150,000 rounds; random salt and IV), and the PIN is never in the link or the WhatsApp message. An 8-digit PIN can be guessed by someone who has the link and tries every PIN, so a longer phrase is safer for sensitive work.
  - The reply code proves which brief was answered, not who answered it.
  - The sign-off page is `noindex`, `no-referrer`, and renders everything as text.
- **Security:**
  - The prompt-injection fence (Gate V6) means text addressed to an AI is never evidence.
  - zod validates every input.
  - Rate limit per IP; input size limit (413 with a clear message).
  - Keys are server-only.
- **Accessibility:**
  - Keyboard reachable, and visible names match accessible names.
  - Radio groups for the pickers, and `lang` on every script so screen readers pronounce it.
  - `role=alert` for errors and `role=status` for notices.
  - Tap targets sized for phones.

## 10. Known limitations

See the README's *Known limitations* section. In short:
- Held-out precision is 94%; on real client messages it is 95.2% (blind set 2, measured once after fixing the 8 bugs that blind set 1, at 83.3%, had found).
- Hindi, Marathi and Tamil precision is 94.6% (87.9% held-out); the errors are correct quotes filed under the wrong decision.
- Rules-only mode confirms only tested patterns.
- Change detection needs a cue word.
- Marathi and Tamil have not been reviewed by a native speaker.
- Scope Lock links are long; without a PIN they are readable by anyone who holds them, and a short PIN can be guessed by someone who has the link.
- The usability test had 5 people in two rounds and one moderator.
- Only websites are modelled.

## 11. Team contributions and disclosures

- **Manas Girdhar** (team leader, solo): the product idea and the Round 1 plan; scope and priorities; reviewing and merging every Round 3 pull request; deployment on Vercel; final testing on real devices; running the usability tests (5 people, two rounds); checking 30 of the 50 Round 3 test labels by hand.
- **AI coding assistant:** an AI coding assistant wrote most of the Round 3 code, tests, datasets and documentation on branches, in the event window, merged into `main` by pull request after CI passed. Those commits carry a co-author line.
- **AI-drafted content:** the 20 reply threads, the 30 multilingual cases and their labels, and the Hinglish, Hindi, Marathi and Tamil question translations were drafted with AI help. Human review is shown per case at `/diagnostics`: 30 of 50 for the Round 3 sets. All 20 reply threads and the 10 Hindi cases were checked by hand against the client's text, with no label changed (review sheets in `docs/review/`). The 20 Marathi and Tamil cases wait for a native speaker.
- **Full disclosures** (libraries, licences, research sources, runtime model): README → *Disclosures*.
