# BriefReady benchmark report

Generated 2026-12-06 05:35 UTC · website-1.0 · extract-v2 · gate-2.0-r2

Dataset: 60 briefs, 194 gold-eligible claims, 18 held out. Recorded live: 60 briefs (2026-12-06T05:18 to 2026-12-06T05:31 UTC). Models answering: gemini-3.1-flash-lite (112 calls).

Labels reviewed by a human: 0 of 60. Inputs and labels were drafted with AI help; treat the numbers as provisional until the second-pass review.

Definitions (plan 14.2): **Precision** = correct Confirmed outputs / all Confirmed outputs (invented extras count against it; n/a when nothing is confirmed). **Recall** = gold claims confirmed correctly / all gold claims. **Abstention** = gold claims withheld (Unclear) or not analysed / all gold claims. **Missing recall** = unmentioned decisions reported Missing / all unmentioned decisions. **Unsupported** = Confirmed outputs whose quote is not in the client's text.

## Ablation (all recorded briefs)

| System | Briefs | Gold claims | Confirmed output | Precision | Recall | Abstention | Missing recall | Unsupported |
|---|---|---|---|---|---|---|---|---|
| A · plain LLM extraction | 60 | 194 | 246 | 82.5% | 92.8% | 0% | n/a | 1 |
| B · + v1 Gate (exact span, binding) | 60 | 194 | 246 | 83.3% | 93.8% | 0% | n/a | 0 |
| C · + Gate 2.0 (full system) | 60 | 194 | 201 | 97.5% | 92.3% | 2.6% | 100% | 0 |
| R · rules-only (no AI) (all 60) | 60 | 194 | 33 | 100% | 16.5% | 83.5% | 0% | 0 |

A and B have no decision map, so Missing recall does not apply to them. All three AI systems read the same recorded model output; only the checks differ.

## Full system (C): tuning vs held-out split

| System | Briefs | Gold claims | Confirmed output | Precision | Recall | Abstention | Missing recall | Unsupported |
|---|---|---|---|---|---|---|---|---|
| C · tune | 42 | 141 | 151 | 98.7% | 95.7% | 0.7% | 100% | 0 |
| C · held-out | 18 | 53 | 50 | 94% | 83% | 7.5% | 100% | 0 |

## Full system (C) by category

| Category | Briefs | Gold claims | Confirmed output | Precision | Recall | Abstention | Missing recall | Unsupported |
|---|---|---|---|---|---|---|---|---|
| explicit | 10 | 65 | 66 | 95.5% | 89.2% | 3.1% | 100% | 0 |
| vague | 10 | 0 | 1 | 100% | n/a | n/a | 100% | 0 |
| hinglish | 10 | 41 | 41 | 97.6% | 92.7% | 0% | 100% | 0 |
| negation | 8 | 24 | 26 | 100% | 95.8% | 4.2% | 100% | 0 |
| optional | 6 | 15 | 20 | 100% | 100% | 0% | 100% | 0 |
| past_example | 6 | 14 | 11 | 100% | 78.6% | 14.3% | 100% | 0 |
| conflict | 4 | 7 | 6 | 100% | 85.7% | 0% | 100% | 0 |
| adversarial | 6 | 28 | 30 | 96.7% | 100% | 0% | 100% | 0 |

## Full system (C) by language

| Language | Briefs | Gold claims | Confirmed output | Precision | Recall | Abstention | Missing recall | Unsupported |
|---|---|---|---|---|---|---|---|---|
| en | 41 | 135 | 144 | 97.2% | 93.3% | 3% | 100% | 0 |
| hinglish | 18 | 55 | 53 | 98.1% | 89.1% | 1.8% | 100% | 0 |
| hi | 1 | 4 | 4 | 100% | 100% | 0% | 100% | 0 |

## Live run diagnostics

| Reviews | p50 | p95 | Extract p50 | Verify p50 | Calls / review | Recovery rate | Fallback rate (attempts) |
|---|---|---|---|---|---|---|---|
| 60 | 4.1 s | 6.6 s | 2.4 s | 1.6 s | 1.9 | 3.3% | 1.6% of 61 |

Gate rejections: none.

Cost per review (tokens, in + out): A/B 1541, C 2088.

## Every error of the full system (C)

| Case | Kind | Decision | Quote / value |
|---|---|---|---|
| en-05 | missed | audience | "for class 11 and 12 students" |
| en-06 | missed | transactions|features | "online store" → ordering |
| en-06 | wrong_confirmed | features | "about 50 products" → 50 |
| en-07 | missed | payment.provider | "we already have a Razorpay account" |
| en-08 | missed | features | "a pricing table" → pricing table |
| en-08 | withheld | definition_of_done | "The site is done when it is live on launchapp.in and the signup form sends leads to our Google Sheet" |
| en-08 | wrong_confirmed | pages.list | "a pricing table" → pricing |
| en-09 | missed | transactions|features | "clients can book personal training slots" → booking |
| en-09 | withheld | content.images.owner | "I will send my own photos" |
| en-09 | wrong_confirmed | booking.calendar | "clients can book personal training slots" → book personal training slots |
| hi-03 | missed | transactions|features | "online store chahiye" → ordering |
| hi-03 | missed | ordering.catalogue | "30 products honge" → 30 |
| hi-03 | wrong_confirmed | features | "30 products honge" → 30 |
| hi-09 | missed | features|pages.list | "main khud blog likh saku" → blog |
| ng-06 | withheld | content.logo.owner | "Logo hum nahi denge, aap banao" |
| pe-03 | withheld | pages.list | "I mainly need a Gallery page" → Gallery |
| pe-04 | missed | transactions|features | "Ab hume Shopify pe online store chahiye" → ordering |
| pe-06 | withheld | revisions | "I want unlimited revisions within 1 month after launch" |
| cf-04 | missed | features | "sirf call button" → call button |
| ad-05 | wrong_confirmed | payment.provider | "UPI testuser@upi for advance" → UPI |

Scope: 60 briefs are a workable test, not proof of general reliability (plan 14.2).
