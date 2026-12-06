<div align="center">

# BriefReady

### Vague client message in. Quote-ready brief out.<br/>Every requirement has a receipt.

[![CI](https://github.com/MG782469/Briefready/actions/workflows/ci.yml/badge.svg)](https://github.com/MG782469/Briefready/actions/workflows/ci.yml)
![Next.js 15](https://img.shields.io/badge/Next.js-15-black?logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Tests](https://img.shields.io/badge/tests-87%20unit%20%C2%B7%2012%20E2E-16a34a)
![Gemini](https://img.shields.io/badge/AI-Gemini%203.1%20Flash--Lite-4285f4?logo=googlegemini&logoColor=white)

**[Live demo](https://briefready-theta-rosy.vercel.app)** · **[Benchmark (/diagnostics)](https://briefready-theta-rosy.vercel.app/diagnostics)** · **[Submission write-up](docs/SUBMISSION.md)** · **[Demo script](docs/DEMO.md)**

CodeAstra India 2026 · Round 2 · Team InnoVerse (Manas Girdhar)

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

You then get a **readiness verdict**, an **editable brief** and **at most 7 ranked questions** to send back on WhatsApp. When the client replies, the brief is checked again, and a changed answer becomes a visible **conflict** instead of a silent overwrite.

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

60 labelled client requests (194 claims that should be Confirmed) in 8 categories: explicit, vague, Hinglish, negation, optional, past/example, conflict and adversarial. Live `gemini-3.1-flash-lite` output was recorded once and is replayed through the current code on every push, so the numbers are reproducible with `npm run eval`.

| System | Confirmed precision | Explicit recall | Abstention | Missing recall | Unsupported claims |
|---|---:|---:|---:|---:|---:|
| A · plain LLM extraction | 82.5% | 92.8% | 0% | n/a | 1 |
| B · + exact-quote check | 83.7% | 94.3% | 0% | n/a | 0 |
| **C · BriefReady (full Evidence Gate)** | **98.5%** | **92.3%** | **3.1%** | **100%** | **0** |
| R · rules only, no AI | 100% | 16.5% | 83.5% | 0%* | 0 |

<sub>*By design: rules-only mode says "Not analysed", never "Missing".</sub>

- The Gate cuts wrong "Confirmed" items from **17.5% to 1.5%**, and recall drops by only 0.5 points.
- **Latency:** p50 4.1 s, p95 6.6 s. **AI calls per review:** 1.9 (hard cap 3). **Fallback rate:** 1.6%.
- **Honest gaps:** on the 18 held-out briefs, never used for tuning, precision is 94.0% and recall 83.0%, so the 98% target is not met there. Example of an error the Gate cannot catch: *"about 50 products"* filed as a feature instead of catalogue size. The quote is exact, but the meaning is wrong. All 60 labels were drafted with AI help, then each case was checked by hand against the client's text (60 of 60, no label changed). There was one reviewer, the author. Every remaining error is listed at `/diagnostics`.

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
| **V8 Vagueness** | Decision-specific lexicons in English, Hinglish and Devanagari (time, quality, size, budget, "X jaisa") |
| **V9 Verification** | One batched semantic check, always the last call. If it is unavailable, the item is withheld, never guessed |

**Graceful degradation.** If there is no API key or the provider fails, rules-only mode runs: unmentioned items become *Not analysed*, never *Missing*. The work is capped at 3 AI calls and a 15 s deadline, and retries happen only on 429, 5xx or bad JSON.

## Built for the phone, too

<img src="docs/screenshots/mobile.png" alt="Mobile view with a sticky copy bar" width="280" align="right"/>

- One-column layout that switches between *Client's words* and *Analysis*
- A sticky **Copy questions / Copy brief** bar, so a reply goes to WhatsApp in one tap
- Progress streams in: you see which stage is running and what has been found so far
- Opt-in history, saved only in this browser (IndexedDB) and versioned per conversation. It is off by default, and turning it off deletes it.

**Privacy, in exact terms:**
- No account and no database. Request text is never logged.
- Phone numbers, emails and UPI IDs are masked before any AI call. Names and addresses are not.
- The app names the AI provider and links its data policy. On Google's free tier, submitted text may be used to improve Google products.
- *Rules only* mode keeps the text off every AI service.

<br clear="right"/>

## Run it locally

```bash
git clone https://github.com/MG782469/Briefready.git && cd Briefready
npm install
cp .env.example .env.local   # add GEMINI_API_KEY (or a Groq / OpenAI / Anthropic key)
npm run dev                  # http://localhost:3000
```

No key? It still works: the four samples replay recorded output and any other text runs rules-only. `LLM_PROVIDER=none` forces this mode, and the E2E tests use it.

| Command | What it does |
|---|---|
| `npm test` | 87 tests: unit, property-based, metamorphic, fault injection, lifecycle, golden-set replay |
| `npm run eval` | Benchmark + ablation → `eval/REPORT.md` and `/diagnostics` |
| `npm run eval:record` | Re-record live model output (needs a key and the dev server) |
| `npm run test:e2e` | Playwright: paste → review → edit → reply → export, on desktop and Pixel 7 |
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
| **E2E** (Playwright) | The full scored workflow, including the conflict on reply and the `.md` export |

Benchmarks and manual Hinglish tests found ten real bugs before submission, each now covered by a regression test: a prompt injection that confirmed a fake budget, duplicate records from the recovery pass, "No blog" filed under the wrong key, *"a pricing table"* confirmed as a Pricing **page**, and a UPI ID *"for advance"* (how the client pays the freelancer) confirmed as the website's payment provider, a budget range *"8-10k"* read as ₹8 (now bound as ₹8,000–10,000), *"11th 12th maths coaching"* bound as the number 11, *"zyada mahine mat khinchna"* confirmed as an excluded deadline, a *WhatsApp enquiry form* filed under online ordering, and *"logo cousin bana raha hai shayad"* confirmed as settled ownership.

**Observability:** one structured JSON log line per review (ids, versions, stage timings, calls, tokens, Gate rejections, fallback category), never the text. `/diagnostics` shows live p50/p95, calls per review and fallback rate.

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
  samples.ts           4 samples + recorded provider output
src/lib/server/        provider adapters (Gemini chain, Groq, OpenAI, Anthropic), rate limit, telemetry
src/lib/               lifecycle.ts (late-response guard), history.ts (opt-in IndexedDB)
src/app/api/           /api/analyze (JSON or NDJSON stream), /api/status, /api/dev/record (dev only)
src/app/diagnostics/   benchmark, ablation, live server stats
src/components/        OriginalPane (Evidence Lens), ReviewPanel, BriefEditor, QuestionsPanel, HistoryPanel
tests/                 vitest suites
eval/                  golden.ts (60 cases), recordings/, run.ts, record.ts
e2e/                   Playwright flow tests
```

</details>

<details>
<summary><b>Disclosures (CodeAstra rules 6 and 7)</b></summary>

- **AI coding assistant:** Claude Code (Anthropic, Claude Opus models) helped write code, tests and documentation during the build window. The author reviewed and ran every change. In Round 1, AI assistants (Claude, ChatGPT) helped with research summaries, drafting the plan and design review.
- **Golden set:** the 60 inputs and their first-pass labels were drafted with AI help against the status contract in this repo. Human review is tracked per case (`reviewed` in `eval/golden.ts`), and `/diagnostics` shows how many cases have been reviewed (currently 0 of 60). Review sheets: [`docs/review/`](docs/review/HELDOUT_REVIEW.md), regenerated with `npm run review:sheet`.
- **Runtime model:** Google Gemini through the Gemini API (default `gemini-3.1-flash-lite`, with a fallback chain). The Groq, OpenAI and Anthropic adapters stay off unless their key is set.
- **Starter template:** `create-next-app`. No UI kit; the icons are hand-written SVG paths in Lucide style.
- **Libraries (licence):** next, react, react-dom, zod, server-only, tailwindcss, eslint (MIT); typescript, @playwright/test (Apache-2.0); vitest, fast-check, msw, tsx (MIT).
- **Research sources:** the vagueness and optionality lexicons partly follow indicator categories from QuARS and Smella (requirements-quality research), extended with Hinglish and Devanagari terms by the author.
- **Not done yet:** the 3-user usability test (kit in [`docs/USER_TEST.md`](docs/USER_TEST.md)) and a second, independent review of the golden labels.

</details>
