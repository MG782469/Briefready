# BriefReady 2.0: every requirement has a receipt

Paste a vague client message (WhatsApp, email, Hinglish) and get a draft project brief. Every item in it is either **quoted from the client**, **marked Unclear**, or **listed as Missing**. Nothing is presented as a fact unless the client's own words back it.

**Live:** https://briefready-theta-rosy.vercel.app · **Benchmark:** https://briefready-theta-rosy.vercel.app/diagnostics · **Code:** https://github.com/MG782469/Briefready

Built for CodeAstra India 2026, Round 2, by team InnoVerse (Manas Girdhar).

## The workflow

1. **Paste** a client request, or pick one of four samples. No sign-in.
2. **Review.** Each decision a website quote depends on (pages, features, budget, deadline, content owners, …) is shown as:
   - **Confirmed**: an exact quote from the client backs it. Hover it and the words light up in the original (Evidence Lens). *Inspect* shows every check it passed.
   - **Unclear**: vague ("jaldi", "budget kam hai"), a preference, conditional, about an old project, or two different answers.
   - **Missing**: never mentioned.
   - Readiness tiles: **Coverage** (decisions mentioned), **Clarity** (decisions settled), **Blockers** (critical groups still open).
3. **Brief.** An editable brief: the quoted original request, a Deliverables checklist, Out of scope, To be confirmed, and notes. Edits are labelled ("wording edited by you", "added by you", "confirmed by you"), so your own additions are never passed off as the client's words. Copy it as Markdown or plain text, or download it as `.md`.
4. **Questions.** At most 7 ranked questions for the client, with answer options. You can edit, reorder, add or delete them, then copy them for WhatsApp or email.
5. **Client replied?** Paste the reply and the brief is re-checked. A changed answer shows as a **conflict** ("which one is final?") and is never silently overwritten.

## How it works: the Evidence Gate

The LLM only *proposes* requirements. Deterministic code decides what may be called Confirmed:

| Layer | What it checks |
|---|---|
| V1 Schema | Valid JSON shape and a known decision key |
| V2 Exact span | The quote must be a contiguous piece of the client's text; no ellipses, no paraphrase |
| V3 Entity binding | Numbers, amounts and dates must appear in the quote ("15k", "2 lakh", "paanch pages", "24 Dec"); otherwise the value is removed |
| V4 Polarity | A negation next to the quote ("No blog") flips the item to an exclusion |
| V5 Modality | required / preferred / optional / conditional, read from the same sentence |
| V6 Context | Past project ("old site cost 15k") and examples are never requirements |
| V7 Conflicts | Different firm values for the same decision become a typed conflict |
| V8 Vagueness | Decision-specific lexicon (time, quality, size, budget, "like X") |
| Fast paths | Tested patterns (page counts, named pages, explicit dates) with no negation, past or example cue nearby |
| V9 Verification | One batched semantic check for everything else, always the last LLM call; if unavailable, the item is withheld |

Other guarantees:

- **PII masking.** Phone numbers, emails and UPI IDs are masked with same-length tokens before any provider call, so every span maps back to the original text.
- **Prompt-injection resistance.** Instructions inside the client text are treated as data. A quote can only confirm what it literally says.
- **Budgets.** At most 3 provider calls, a 15 s server deadline, and per-call timeouts. Retries happen only on 429/5xx/bad JSON, and only within the budget.
- **Graceful degradation.** With no key, or if the provider fails, rules-only mode runs: unmentioned items become "Not analysed", never "Missing". Samples fall back to recorded output, labelled as such.

## Run locally

```bash
npm install
cp .env.example .env.local   # add GEMINI_API_KEY (or Groq / OpenAI / Anthropic)
npm run dev                  # http://localhost:3000
npm test                     # unit, property, metamorphic, fault-injection, lifecycle, golden-set replay
npm run eval                 # benchmark + ablation report -> eval/REPORT.md, shown at /diagnostics
npm run test:e2e             # Playwright: paste -> review -> edit -> reply -> export (desktop + phone)
npm run build
```

`LLM_PROVIDER=none` runs the app with no AI at all: samples use the recorded demo output and everything else runs rules-only. The E2E tests use this mode.

Deploying to Vercel takes no code changes: set `GEMINI_API_KEY` in the project settings.

## Code map

```
src/lib/engine/    pure TypeScript, no framework, unit-tested
  types.ts         zod schemas + types, version tags
  schema.ts        website-1.0: 17 base decisions (weight 36, 8 critical groups) + modules
  lexicon.ts       vague / negation / modality / past / example lexicons (English, Hinglish, Devanagari)
  text.ts          sentences, clauses, PII masking, exact span location
  normalize.ts     numbers (k, lakh, number words), dates (24 Dec, Diwali)
  gate.ts          Evidence Gate V1-V8, dedupe, conflicts
  coverage.ts      module activation, decision map, Readiness (Coverage / Clarity / Blockers)
  questions.ts     question ranking: impact × blocker × (1 + dependents) / effort
  composer.ts      brief composition, Markdown / plain-text export
  pipeline.ts      mask → extract → gate → recover → conflicts → verify → score
  samples.ts       4 samples + recorded provider output (used in tests and as fallback)
src/lib/server/    provider adapters (Gemini chain, Groq, OpenAI, Anthropic), rate limit, telemetry
src/lib/           lifecycle.ts (late-response guard), history.ts (opt-in IndexedDB history)
src/app/api/       /api/analyze (JSON or streamed NDJSON progress), /api/status, /api/dev/record (dev only)
src/app/diagnostics/  benchmark, ablation and live server stats
src/components/    OriginalPane (Evidence Lens), ReviewPanel, BriefEditor, QuestionsPanel, HistoryPanel
tests/             unit, property, metamorphic, fault-injection, lifecycle, golden-set replay
eval/              golden.ts (60 labelled cases), recordings/ (live model output), run.ts (report), record.ts
e2e/               Playwright flow tests
```

## Testing and evidence

| What | Where | Runs |
|---|---|---|
| Plan's worked examples (exact readiness numbers) | `tests/examples.test.ts` | every push |
| Evidence Gate layers V1-V8, masking, conflicts | `tests/gate.test.ts` | every push |
| Property-based invariants (fast-check): every Confirmed span is a verbatim slice of the message; masking keeps offsets; user-added items never raise Clarity; an incomplete review never says Missing; brief quotes exist in the client text | `tests/property.test.ts` | every push |
| Metamorphic + normalisation: three wordings of "3 pages, Rs 15,000" give the same requirements; "15k", "three", "20 Dec", "25 hazaar"; unstated currency or year never added | `tests/metamorphic.test.ts` | every push |
| Fault injection (MSW against the real Gemini adapter): 429, 5xx, invalid JSON, empty output, hanging provider, missing model, failed verification, user cancel | `tests/faults.test.ts` | every push |
| Lifecycle guard: timeout, cancel, re-analysis, late response for an older revision | `tests/lifecycle.test.ts` | every push |
| Golden set: 60 labelled requests in 8 categories, scored by replaying recorded live model output | `eval/golden.ts`, `tests/golden.test.ts` | every push |
| Benchmark + ablation (A plain LLM, B + v1 Gate, C full Gate 2.0, R rules-only) | `eval/run.ts` → `eval/REPORT.md`, `/diagnostics` | every push (replay); live re-record with `npm run eval:record` |
| End to end (Playwright, desktop + Pixel 7) | `e2e/flow.spec.ts` | every push |
| Usability test, 3 users | `docs/USER_TEST.md` | kit ready; sessions not run yet |

CI: `.github/workflows/ci.yml` runs type-check, lint, all tests, the benchmark replay, the build and the E2E suite.

**Observability.** Each review writes one structured JSON log line with request id, versions, stage timings, calls, tokens, Gate rejection reasons and the fallback category. Request text is never logged or stored. `/diagnostics` shows the benchmark, the ablation table and this server's live p50/p95 latency, calls per review and fallback rate.

**Privacy, in exact terms.** No account and no database. Request bodies are never logged. Only the four public sample texts are cached on the server. Phone numbers, emails and UPI IDs are masked before any AI call; names and addresses are not. The privacy line names the provider and links to its data policy (on Google's free tier, submitted text may be used to improve Google products). Rules-only mode keeps the text off every AI service. History is off by default. If the user switches it on, reviews are saved only in this browser's IndexedDB, versioned per conversation, and can be deleted one by one; switching history off deletes all of it.

## Disclosures (CodeAstra rules 6 and 7)

- **AI coding assistant:** Claude Code (Anthropic, Claude Opus models) helped write code, tests and documentation during the build window. Every change was reviewed and run by the author. In Round 1, AI assistants (Claude, ChatGPT) helped with research summaries, drafting the plan and design review.
- **Golden set:** the 60 inputs and their first-pass labels were drafted with AI help against the status contract in this repo. Human review is tracked per case (`reviewed` in `eval/golden.ts`), and the report shows how many cases have been reviewed.
- **Runtime model:** Google Gemini through the Gemini API (default `gemini-3.1-flash-lite`, with a fallback chain). Groq, OpenAI and Anthropic adapters are included but off unless their key is set.
- **Starter template:** `create-next-app` (Next.js). No UI kit; the icons are hand-written SVG paths in Lucide style.
- **Libraries (licence):** next, react, react-dom, zod, server-only, tailwindcss, eslint (MIT); typescript, @playwright/test (Apache-2.0); vitest, fast-check, msw, tsx (MIT).
- **Research sources:** the vagueness and optionality lexicons partly follow indicator categories catalogued by QuARS and Smella (requirements-quality research), extended with Hinglish and Devanagari terms by the author.

See [docs/SUBMISSION.md](docs/SUBMISSION.md) for the Round 2 submission write-up.
