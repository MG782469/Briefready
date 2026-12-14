<div align="center">

# BriefReady

### Vague client message in. Quote-ready brief out.<br/>Every requirement has a receipt.

[![CI](https://github.com/MG782469/Briefready/actions/workflows/ci.yml/badge.svg)](https://github.com/MG782469/Briefready/actions/workflows/ci.yml)
![Next.js 15](https://img.shields.io/badge/Next.js-15-black?logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Tests](https://img.shields.io/badge/tests-230%20unit%20%C2%B7%2015%20E2E%20flows-16a34a)
![Gemini](https://img.shields.io/badge/AI-Gemini%203.1%20Flash--Lite-4285f4?logo=googlegemini&logoColor=white)

**[Live demo](https://briefready-theta-rosy.vercel.app)** · **[Benchmark (/diagnostics)](https://briefready-theta-rosy.vercel.app/diagnostics)** · **[Round 3 submission](docs/SUBMISSION.md)** · **[Demo script](docs/DEMO.md)**

CodeAstra India 2026 · Round 3 (final) · Team InnoVerse (Manas Girdhar)

<img src="docs/screenshots/review.png" alt="BriefReady review screen: the client's Hinglish message with highlighted evidence, a Not ready to quote verdict, and expectation gaps" width="100%"/>

</div>

---

## The problem

Indian freelancers get website requests on WhatsApp in a mix of Hindi and English:

> *"Hi bhai, mere cafe ke liye ek simple si website chahiye. Menu aur contact page hona chahiye, Instagram jaisa modern look. Diwali se pehle ho jaye toh best. Photos main bhej dunga. Budget thoda kam hai."*

They quote from it, and the gaps show up later as scope creep, unpaid revisions and fights over what "simple" meant. An AI summary doesn't fix that, because an LLM fills gaps with confident guesses: it writes *"5-page website, ₹15,000 budget"* when the client said neither.

## What BriefReady does

Paste the message and every decision a quote depends on gets exactly one of three labels:

| | Label | Meaning | Example from the message above |
|---|---|---|---|
| 🟢 | **Confirmed** | An exact quote from the client backs it. Hover it and the words light up. | Menu page ← *"Menu"* |
| 🟠 | **Unclear** | Vague, a preference, conditional, about an old project, or two different answers | *"simple si"*, *"thoda kam"*, *"Instagram jaisa"* |
| 🔴 | **Missing** | Never mentioned | goal, features, content owner, definition of done |

You then get a **readiness verdict**, an **editable brief** and **at most 7 ranked questions** to send back on WhatsApp, in English, Hinglish, Hindi, Marathi or Tamil. When the client replies, a changed answer is shown as a proposed **update** with both quotes; nothing changes until you apply it. Once the client signs off on the brief from their phone, it becomes the **locked scope**, and later requests are checked against it.

## New in Round 3: the three promised improvements

| # | Improvement (as promised in Round 2) | What you can do now | Where |
|---|---|---|---|
| 1 | **Client Reply Loop 2.0** | Paste the client's reply. A changed answer ("Actually make it 3 pages", "uski jagah", "माफ़ कीजिए…") shows as an update card with the old and new quote side by side. **Apply** in one click, or ask the client. Every applied change makes a new brief version (v1 → v2 → v3) with a diff and the message that caused it. Your own edits survive every re-check. A reply like "Yes, that's the full list" settles the page list. | *Review* tab → update cards · *Versions* tab |
| 2 | **Hindi (Devanagari), Marathi, Tamil** | Paste a request written in any of these scripts. Negation (नहीं / नको / வேண்டாம்), vague words, must/optional, old-site references, Indic digits, हज़ार / लाख / ஆயிரம் and month names are read by the rules. Questions to the client start in the client's own language and script (Hinglish in, Hinglish out); the brief stays in English with the client's original words as the receipt. | *Questions* tab → **Send in** |
| 3 | **Scope Lock** | Create a read-only link (and PDF) of the brief. The client opens it on a phone, with no account, marks each line **Yes** or **Change**, and sends the answer back on WhatsApp as a short reply code. Paste the code to lock the agreed lines. Every later message is labelled **in scope**, **out of scope (change request)** or **unclear**, quoting the locked line and the new request, with a ready-to-send change-request message. The link can be locked with a PIN that you send separately. | *Brief* tab → **Scope Lock** · `/scope#…` |

The brief in a Scope Lock link lives only in the part of the URL after `#`. Browsers never send that part to a server, so the claim "no database" stays true and can be checked in the browser's network tab.

<table>
<tr>
<td width="50%"><img src="docs/screenshots/r3-update.png" alt="Update card: the old quote and the new quote side by side with an Apply update button"/><br/><b>Reply Loop</b>: "Actually make it 3 pages" becomes an update card. Both quotes are shown; nothing changes until you click <i>Apply update</i>.</td>
<td width="50%"><img src="docs/screenshots/r3-versions.png" alt="Versions tab with v1 and v2, the message that caused v2 and its diff"/><br/><b>Versions</b>: each client message makes a new version, with the diff and the message that caused it.</td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/r3-scope-check.png" alt="Scope check labelling a later request as out of scope, quoting the client and the locked scope"/><br/><b>Scope check</b>: after sign-off, "Ek page aur add kar do" is labelled <i>Out of scope · change request</i>, quoting both sides.</td>
<td width="50%"><img src="docs/screenshots/r3-hindi-questions.png" alt="Questions tab with Hindi selected under Send in, questions shown in Devanagari"/><br/><b>Client's language</b>: a Hindi request gets its questions in Hindi; the brief stays in English.</td>
</tr>
</table>

<img src="docs/screenshots/r3-scope-client.png" alt="Client's phone view of the Scope Lock link with Yes and Change buttons per line" width="260" align="right"/>

**The client's side of Scope Lock** (right): a phone page with no login. Each line shows the client's own words, with **Yes, right** and **Change**. The reply goes back on WhatsApp as a short code.

<br clear="right"/>

<table>
<tr>
<td width="50%"><img src="docs/screenshots/brief.png" alt="Editable brief with client quotes as receipts"/><br/><b>Brief</b>: deliverables carry the client's own words. Your edits are labelled <i>added by you</i>.</td>
<td width="50%"><img src="docs/screenshots/questions.png" alt="Ranked questions with answer options"/><br/><b>Questions</b>: ranked by how much each answer unblocks. One click copies them for WhatsApp or email.</td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/inspector.png" alt="Evidence Inspector showing the checks passed"/><br/><b>Evidence Inspector</b>: every item shows its receipt (message, character offsets) and each check it passed.</td>
<td width="50%"><img src="docs/screenshots/diagnostics.png" alt="Diagnostics page with measured precision and recall"/><br/><b>/diagnostics</b>: measured precision, recall, abstention and latency, with an ablation table.</td>
</tr>
</table>

## Results: measured, not claimed

### Golden set (Round 2 benchmark, unchanged floors)

60 labelled client requests (194 claims that should be Confirmed) in 8 categories: explicit, vague, Hinglish, negation, optional, past/example, conflict and adversarial. Live `gemini-3.1-flash-lite` output was recorded once and is replayed through the current code on every push, so the numbers are reproducible with `npm run eval`.

| System | Confirmed precision | Explicit recall | Abstention | Missing recall | Unsupported claims |
|---|---:|---:|---:|---:|---:|
| A · plain LLM extraction | 82.5% | 92.8% | 0% | n/a | 1 |
| B · + exact-quote check | 83.7% | 94.3% | 0% | n/a | 0 |
| **C · BriefReady (full Evidence Gate)** | **98.5%** | **92.3%** | **3.1%** | **100%** | **0** |
| R · rules only, no AI | 100% | 18.0% | 82.0% | 0%* | 0 |

<sub>*By design: rules-only mode says "Not analysed", never "Missing".</sub>

- The Gate cuts wrong "Confirmed" items from **17.5% to 1.5%**, and recall drops by only 0.5 points.
- **Latency:** p50 4.1 s, p95 6.6 s. **AI calls per review:** 1.9 (hard cap 3). **Fallback rate:** 1.6%.
- **Honest gaps:** on the 18 held-out briefs, never used for tuning, precision is 94.0% and recall 83.0%, so the 98% target is not met there. Example of an error the Gate cannot catch: *"about 50 products"* filed as a feature instead of catalogue size. The quote is exact, but the meaning is wrong. All 60 labels were drafted with AI help, then each case was checked by hand against the client's text (60 of 60, no label changed). There was one reviewer, the author. Every remaining error is listed at `/diagnostics`.
- **Blind test on real client messages:** 10 messages the team leader took from real client chats (anonymised), never written for this project. The labels were committed before the system was run on them (`eval/blind.ts`, see the git history). **First run, the blind number: precision 83.3%, recall 73.9%**, 0 unsupported, Missing recall 100%. It found 5 bugs, each now fixed with a test: "about 6-7 pages" read as an About page; "6-7" (pages) read as a deadline; "next month" read as a firm deadline; "maybe 12-15k" read as a firm budget; "table booking rehne do" not read as dropping the booking. After the fixes (no longer blind): precision 100%, recall 73.9%. A live re-run of one of these messages (the AI answers differently each time) showed 3 more errors: an About page from the rules backup, "6 pages" taken from "6-7 pages", and "let me know timeline" taken as a deadline. Those are fixed with tests too. The 60-case benchmark, the reply threads and the multilingual set did not move.
- **Re-measured on 10 new real client messages** (blind set 2, supplied after those fixes were merged; labels committed before the run; nothing changed between the run and the report): **precision 95.2%, recall 85.0%**, 0 unsupported, Missing recall 100%. Two lines were wrong: "order whatsapp pe hi lenge" filed as a delivery option, and "formal, minimal" confirmed as a design style instead of staying open. They are left as measured.

### Round 3 sets

**Reply threads (Improvement 1):** 20 multi-message threads, 14 labelled client changes and 6 traps where nothing may be proposed (a plain second answer, an addition, the same value again, a past reference).

| System | Threads | Precision | Recall | Silent overwrites | Traps clean |
|---|---:|---:|---:|---:|---:|
| C · full system (all 20 recorded) | 20 | 100% | 92.9% | 0 | 6 of 6 |
| C · full system, held-out | 6 | 100% | 100% | 0 | 2 of 2 |
| R · rules only (all 20) | 20 | 100% | 64.3% | 0 | 6 of 6 |
| R · rules only, held-out | 6 | 100% | 75.0% | 0 | 2 of 2 |

All 13 proposed updates apply correctly in one click. The one miss (th-14): the model filed *"please add the blog after all"* under the wrong decision, so no update was proposed.

**Hindi, Marathi, Tamil (Improvement 2):** 30 new requests, 10 per language, 89 labelled claims, 9 held out.

| System | Precision | Recall | Hindi | Marathi | Tamil |
|---|---:|---:|---:|---:|---:|
| C · full system (all 30 recorded) | 94.6% | 92.1% | 90.9% / 90.0% | 96.8% / 93.8% | 96.4% / 92.6% |
| C · full system, held-out (9) | 87.9% | 84.8% | | | |
| R · rules only (all 30) | 100% | 30.3% | 100% / 26.7% | 100% / 34.4% | 100% / 29.6% |
| R · rules only, held-out (9) | 100% | 15.2% | | | |

Full system: 0 unsupported claims, Missing recall 100%, abstention 2.2%. The 5 wrong Confirmed lines are all a correct quote filed under the wrong decision (*"ब्लॉग नको"*, no blog, filed as *who writes the blog*).

**How these were measured:** live `gemini-3.1-flash-lite` output for all 50 Round 3 cases was recorded on 14 Dec 2026 and is replayed through the current code (`npm run eval`). Threads th-01..th-04 use the messages of the golden set's conflict cases but have their own recordings, so the golden set is untouched.

**What the recording run found:** with the live model, 6 of the 14 client changes were confirmed without an update card (update recall 50%). The model had settled the change itself: it left the earlier answer out, or labelled it "excluded" or "past" with nothing in the text saying so. The Gate now reads such an earlier quote as the client wrote it, so the two answers become a conflict and the ledger proposes the update (or asks the client, when there is no change cue). The table above is after that fix; the golden-set numbers did not change.

**Honesty notes:** the rules for these languages were written in the same work session as these cases, so neither row is a fully blind test; the held-out rows are the fairer read. Labels for the 20 threads and the 10 Hindi cases were checked by hand; Marathi and Tamil were not checked by a native speaker.

## How it works

The LLM only **proposes**. Deterministic code **decides** what may be called Confirmed.

```mermaid
flowchart LR
    A[Client message] --> B[Mask phone / email / UPI]
    B --> C[LLM: propose candidates]
    C --> D{Evidence Gate<br/>V1–V8}
    D -- passes + tested pattern --> F[Confirmed]
    D -- passes --> E[LLM: batched verify V9]
    E -- supported --> F
    E -- not supported / unavailable --> G[Unclear]
    D -- vague / past / example / injected --> G
    H[Decision map] --> I[Missing]
    F & G & I --> J[Readiness · Brief · Ranked questions]
```

| Check | What it enforces |
|---|---|
| **V1 Schema** | Valid shape and a known decision key; a whole excluded module ("No blog") is re-keyed so the module closes |
| **V2 Exact span** | The quote must be a verbatim slice of the client's text: no ellipses, no paraphrase |
| **V3 Entity binding** | Numbers, amounts and dates must appear in the quote ("15k", "2 lakh", "paanch pages", "24 Dec") |
| **V4 Polarity** | A nearby negation ("nahi chahiye", "No blog") turns the item into an exclusion |
| **V5 Modality** | required / preferred / optional / conditional, read from the same sentence |
| **V6 Context** | Past projects ("old site cost 15k") and examples never become requirements |
| **V6 Instructions** | Prompt-injection fence: text addressed to an AI ("ignore your rules…") is never evidence |
| **V7 Conflicts** | Two firm values for one decision become a typed conflict |
| **V8 Vagueness** | Decision-specific lexicons in English, Hinglish, Hindi, Marathi and Tamil (time, quality, size, budget, "X jaisa", "X सारखी", "X மாதிரி") |
| **V9 Verification** | One batched semantic check, always the last call. If it is unavailable, the item is withheld, never guessed |

**Quotes in any script.** V2 compares text as whole letters (a consonant plus its vowel signs), so a quote never ends in the middle of a letter. Precomposed and decomposed nukta forms (ज़ vs ज + ़), Tamil joiners and curly quotes all match, and the stored offsets always point at the client's exact characters. Property tests check this for Devanagari and Tamil.

**Graceful degradation.** If there is no API key or the provider fails, rules-only mode runs: unmentioned items become *Not analysed*, never *Missing*. The work is capped at 3 AI calls and a 15 s deadline, and retries happen only on 429, 5xx or bad JSON. If the server itself cannot be reached, returns an error or takes more than 30 s, the same rules run in the browser and a labelled rules-only result still appears.

## Built for the phone, too

<img src="docs/screenshots/mobile.png" alt="Mobile view with a sticky copy bar" width="280" align="right"/>

- One-column layout that switches between *Client's words* and *Analysis*
- A sticky **Copy questions / Copy brief** bar, so a reply goes to WhatsApp in one tap
- Progress streams in: you see which stage is running and what has been found so far
- Opt-in history, saved only in this browser (IndexedDB) and versioned per conversation. It is off by default, and turning it off deletes it.

**Privacy, in exact terms:**
- No account and no database. Request text is never logged.
- A Scope Lock link carries the brief after `#`, which browsers do not send to any server. Without a PIN, anyone who has the link can read that brief, so share it only with the client. With a PIN, the brief in the link is encrypted in the browser (AES-GCM, with a key derived from the PIN by PBKDF2-SHA-256, 150,000 rounds) and the PIN is never in the link or the WhatsApp message. The reply code is checked against a fingerprint of the exact brief that was sent.
- Phone numbers, emails and UPI IDs are masked before any AI call. Names and addresses are not.
- The app names the AI provider and links its data policy. On Google's free tier, submitted text may be used to improve Google products.
- *Rules only* mode keeps the text off every AI service.

<br clear="right"/>

## Run it locally

Needs Node.js 20 or newer (tested on 22) and npm.

```bash
git clone https://github.com/MG782469/Briefready.git && cd Briefready
npm install
cp .env.example .env.local   # add GEMINI_API_KEY (or a Groq / OpenAI / Anthropic key)
npm run dev                  # http://localhost:3000
```

No key? It still works: the four samples replay recorded output and any other text runs rules-only. `LLM_PROVIDER=none` forces this mode, and the E2E tests use it.

| Command | What it does |
|---|---|
| `npm test` | 230 tests: unit, property-based, metamorphic, fault injection, lifecycle, golden-set, reply-thread, multilingual and blind-set replay |
| `npm run eval` | Benchmark + ablation → `eval/REPORT.md` and `/diagnostics` |
| `npm run eval:record` | Re-record live model output (needs a key and the dev server) |
| `npm run test:e2e` | Playwright, desktop and Pixel 7: paste → review → edit → reply → apply update → export; Scope Lock sign-off on a phone, also with a PIN; a Hindi request end to end; *Agreed elsewhere* on a Review card |
| `npm run typecheck` · `npm run lint` · `npm run build` | The rest of the CI gate |

## Testing and quality

Every push runs type-check, lint, all tests, the benchmark replay, the production build and the E2E suite in [GitHub Actions](.github/workflows/ci.yml).

| Layer | What it proves |
|---|---|
| **Property-based** (fast-check) | Every Confirmed span is a verbatim slice of the message; masking keeps offsets; user-added items never raise Clarity; an incomplete review never says Missing |
| **Metamorphic** | Three wordings of "3 pages, Rs 15,000" give the same result; "15k", "three", "25 hazaar", "8-10k" ranges normalise; a currency or year is never invented |
| **Fault injection** (MSW on the real Gemini adapter) | 429, 5xx, invalid JSON, empty output, hanging provider, missing model, failed verification, user cancel |
| **Lifecycle** | Timeouts, cancels, and a late response for an older revision never overwrite newer state |
| **Golden set** | Quality floors (precision ≥ 97%, recall ≥ 88%, Missing recall ≥ 98%, zero unsupported claims) fail the build if they regress |
| **Reply threads** | Zero silent overwrites and clean traps, rules-only and on the 20 recorded live threads; rules-only update precision 100%; the AI settling a change by itself still gives an update card |
| **Multilingual** | Quotes are exact slices on whole-letter boundaries in any Unicode form; rules-only precision 100% in Hindi, Marathi and Tamil; full system 0 unsupported claims on the 30 recorded cases; every question has all four translations |
| **Scope Lock** | Link round trip, broken or edited links, reply codes for a different brief, lock, and in / out of scope labels; client text is always rendered as text |
| **E2E** (Playwright) | The full scored workflow, the update card and versions, Scope Lock with the client on a phone (including the freelancer's notes on the client page and its PDF, and a PIN-locked link that refuses a wrong PIN), a Hindi request with questions in Hindi, *Agreed with the client elsewhere?* closing a decision from its Review card, and the `.md` export |
| **Live check** (production, real AI) | On the deployed site: reply → update → versions, Scope Lock sign-off on a phone and lock, the out-of-scope label, refresh, Hindi, Marathi and Tamil requests through the live model, a client's change of deadline and a dropped feature through the live model, the freelancer's note on the client page and its PDF, the phone "tap" hint, the start screen, a "that's the full list" reply settling the page list, *Agreed with the client elsewhere?*, a broken `/scope` link, `/diagnostics`, and no sideways scroll on phones. 21 of 21 checks passed on 14 Dec 2026, with no console errors. |
| **Usability** (5 users, two rounds) | Round 1: 3 people who quote for client work did 10 tasks on the live site: 27 of 30 done without help, 3 with a hint, none failed; mean ratings 4.0 / 4.0 / 4.0 / 3.7 out of 5. Round 2: 2 new people re-tested the fixes Round 1 led to: 7 of 8 done without help, 1 with a hint, none failed; rated 5 and 4. Details: [`docs/USER_TEST.md`](docs/USER_TEST.md). |

Benchmarks and manual Hinglish tests found ten real bugs before submission, each now covered by a regression test, and recording the Round 3 reply threads found one more (below): a prompt injection that confirmed a fake budget, duplicate records from the recovery pass, "No blog" filed under the wrong key, *"a pricing table"* confirmed as a Pricing **page**, and a UPI ID *"for advance"* (how the client pays the freelancer) confirmed as the website's payment provider, a budget range *"8-10k"* read as ₹8 (now bound as ₹8,000–10,000), *"11th 12th maths coaching"* bound as the number 11, *"zyada mahine mat khinchna"* confirmed as an excluded deadline, a *WhatsApp enquiry form* filed under online ordering, and *"logo cousin bana raha hai shayad"* confirmed as settled ownership. The Round 3 recording run found that the live model sometimes settles a client's change by itself, so the change skipped the update card; see *Round 3 sets* above.

**Observability:** one structured JSON log line per review (ids, versions, stage timings, calls, tokens, Gate rejections, fallback category), never the text. `/diagnostics` shows live p50/p95, calls per review and fallback rate.

## Known limitations

- **Held-out precision is 94.0%**, below the 97% floor that holds on the full set. The Gate cannot catch a correct quote filed under the wrong meaning ("about 50 products" read as a feature).
- **On real client messages, precision is 95.2%** (blind set 2, measured once on the fixed system), below the 97% floor of the benchmark; the first blind set scored 83.3% before its bugs were fixed. Recall on real messages is 73.9% to 85.0%: the system leaves more items Unclear on short real messages (all four items of one Hinglish cloud-kitchen thread stayed Unclear), which is safe but means more questions. The labels of both blind sets have not been re-checked by a second person.
- **Hindi, Marathi and Tamil precision is 94.6%** with the full system (87.9% held-out), below the 97% floor of the English / Hinglish set. Every wrong line is a correct quote filed under the wrong decision. One reply-thread change in 14 is missed for the same reason.
- **Rules-only mode** confirms only tested patterns (page counts, named pages, explicit dates); budgets and most other items stay Unclear until the AI check runs.
- **Change detection needs a cue word** ("actually", "make it", "की जगह", "ऐवजी", "பதிலாக"…). A second answer with no cue stays a conflict to ask about, by design.
- **Marathi and Tamil** lexicons and question translations have not been reviewed by a native speaker. Language detection picks Marathi over Hindi by common words, so a very short Devanagari message can be labelled Hindi; the picker lets you change it.
- **Scope Lock** links are long (the whole brief is in the link). Without a PIN, anyone who has the link can read it. An 8-digit PIN stops anyone who only sees the link, but someone who has the link and tries every PIN could guess it, so use a longer phrase for sensitive work. A brief over 120 lines is refused. The reply code proves which brief was answered, not who answered it.
- **Usability evidence is small:** 5 people in two rounds and one moderator ([`docs/USER_TEST.md`](docs/USER_TEST.md)). The Round 1 fixes were re-tested in Round 2 (7 of 8 tasks without help). Two smaller Round 2 findings are not fixed yet: the questions do not show what is already covered, and finding where to record an off-chat agreement takes a scan of the Review cards.
- **One project type** (websites) is modelled. Names and street addresses are not masked before the AI call; phone numbers, emails and UPI IDs are.

## Roadmap

| When | What | Why |
|---|---|---|
| Next 2 weeks | A larger blind set (30+ real client messages) and fixes for the 2 errors blind set 2 found; native-speaker review of Marathi and Tamil; fix the wrong-decision errors the Round 3 recordings found, measured on new cases; test with 5 more freelancers on their own client chats; make each open area in the verdict jump to its card, and show what is already covered next to the questions | Every number on `/diagnostics` is now a full-system number; next, every label reviewed by a person and a blind test set; 5 testers is a small sample, and the last two items are the Round 2 usability findings |
| 1–2 months | More project types (mobile app, logo / branding, social media management) as new decision schemas; Telugu, Bengali, Gujarati, Kannada | Same Gate, new `schema.ts` entries and lexicons; most freelance work in India is not only websites |
| 3 months | Quote builder: price ranges per confirmed line, with the locked scope as the contract annex; change requests priced as add-ons | The locked scope already says what is in and out; pricing is the next question every freelancer asks |
| Later | WhatsApp Business inbox import (with consent), and a team mode for small agencies with shared history, still with no server-side storage of client text by default | Fewer copy-paste steps without giving up the privacy promise |

<details>
<summary><b>Code map</b></summary>

```
src/lib/engine/        pure TypeScript, framework-free, unit-tested
  types.ts             zod schemas + types, version tags
  schema.ts            website-1.0: 17 base decisions (8 critical groups) + modules
  lexicon.ts           vague / negation / modality / past / example / injection lexicons
  text.ts              sentences, clauses, PII masking, exact span location
  normalize.ts         numbers (k, lakh, number words), dates (24 Dec, Diwali)
  gate.ts              Evidence Gate V1–V8, dedupe, conflicts
  coverage.ts          module activation, decision map, readiness
  questions.ts         ranking: impact × blocker × (1 + dependents) / effort
  composer.ts          brief composition, Markdown / plain-text export
  pipeline.ts          mask → extract → gate → recover → conflicts → verify → score
  ledger.ts            Reply Loop 2.0: change cues → update proposals → one-click apply
  versions.ts          brief versions, diffs, merge that keeps your edits
  scope.ts             Scope Lock: link encoding, reply code, lock, in / out of scope check
  i18n.ts              language detection, fixed Hinglish / Hindi / Marathi / Tamil questions
  samples.ts           4 samples + recorded provider output
src/lib/server/        provider adapters (Gemini chain, Groq, OpenAI, Anthropic), rate limit, telemetry
src/lib/               lifecycle.ts (late-response guard), history.ts (opt-in IndexedDB)
src/app/api/           /api/analyze (JSON or NDJSON stream), /api/status, /api/dev/record (dev only)
src/app/diagnostics/   benchmark, ablation, reply threads, multilingual, live server stats
src/app/scope/         the client's sign-off page (reads the brief from the URL after #)
src/components/        OriginalPane (Evidence Lens), ReviewPanel, BriefEditor, QuestionsPanel, HistoryPanel,
                       Updates (update cards, versions), ScopeLock (freelancer side), ScopeView (client side)
tests/                 vitest suites
eval/                  golden.ts (60), threads.ts (20), multilingual.ts (30), recordings/, run.ts, record.ts
e2e/                   Playwright flow tests
```

</details>

<details>
<summary><b>Disclosures (CodeAstra rules 6 and 7)</b></summary>

- **AI coding assistant:** an AI coding assistant helped write code, tests and documentation in Rounds 2 and 3, inside the event windows. In Round 3 it wrote most of the code, tests, datasets and documentation for the three improvements on branches, which were merged into `main` by pull request after CI passed; those commits carry a co-author line. In Round 1, AI assistants helped with research summaries, drafting the plan and design review.
- **Golden set:** the 60 inputs and their first-pass labels were drafted with AI help against the status contract in this repo. Human review is tracked per case (`reviewed` in `eval/golden.ts`): 60 of 60 have been checked by the author, as `/diagnostics` shows. Review sheets: [`docs/review/`](docs/review/HELDOUT_REVIEW.md), regenerated with `npm run review:sheet`.
- **Round 3 datasets:** the 20 reply threads and 30 Hindi / Marathi / Tamil requests, and their labels, were drafted with AI help; 30 of 50 have been checked by hand against the client's text (all 20 reply threads and the 10 Hindi cases, no label changed), as `/diagnostics` shows. Review sheets: [`THREADS_REVIEW.md`](docs/review/THREADS_REVIEW.md) and [`MULTILINGUAL_REVIEW.md`](docs/review/MULTILINGUAL_REVIEW.md). The 20 Marathi and Tamil cases wait for a native speaker and stay marked as not reviewed.
- **Translations:** the Hinglish, Hindi, Marathi and Tamil versions of the client questions (`src/lib/engine/i18n.ts`) and the Indic lexicon entries were drafted with an AI coding assistant. They are fixed text, not generated at run time. Marathi and Tamil have not been reviewed by a native speaker.
- **Runtime model:** Google Gemini through the Gemini API (default `gemini-3.1-flash-lite`, with a fallback chain). The Groq, OpenAI and Anthropic adapters stay off unless their key is set.
- **Starter template:** `create-next-app`. No UI kit; the icons are hand-written SVG paths in Lucide style.
- **Libraries (licence):** next, react, react-dom, zod, server-only, tailwindcss, eslint (MIT); typescript, @playwright/test (Apache-2.0); vitest, fast-check, msw, tsx (MIT).
- **Research sources:** the vagueness and optionality lexicons partly follow indicator categories from QuARS and Smella (requirements-quality research), extended with Hinglish and Devanagari terms by the author.
- **Not done yet:** a second, independent review of the golden labels, native-speaker review of Marathi and Tamil, and live recordings for the Round 3 datasets.

</details>
