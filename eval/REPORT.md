# BriefReady benchmark report

Generated 2026-12-14 08:51 UTC · website-1.0 · extract-v2 · gate-2.1-r3

Dataset: 60 briefs, 194 gold-eligible claims, 18 held out. Recorded live: 60 briefs (2026-12-06T05:18 to 2026-12-06T05:31 UTC). Models answering: gemini-3.1-flash-lite (112 calls).

Labels reviewed by a human: 60 of 60. Inputs and first-pass labels were drafted with AI help; reviewed cases were re-checked by one person (the author) against the client's text (docs/review/). A single reviewer is still a limit: a second, independent reviewer would make the labels stronger.

Definitions (plan 14.2): **Precision** = correct Confirmed outputs / all Confirmed outputs (invented extras count against it; n/a when nothing is confirmed). **Recall** = gold claims confirmed correctly / all gold claims. **Abstention** = gold claims withheld (Unclear) or not analysed / all gold claims. **Missing recall** = unmentioned decisions reported Missing / all unmentioned decisions. **Unsupported** = Confirmed outputs whose quote is not in the client's text.

## Ablation (all recorded briefs)

| System | Briefs | Gold claims | Confirmed output | Precision | Recall | Abstention | Missing recall | Unsupported |
|---|---|---|---|---|---|---|---|---|
| A · plain LLM extraction | 60 | 194 | 246 | 82.5% | 92.8% | 0% | n/a | 1 |
| B · + v1 Gate (exact span, binding) | 60 | 194 | 246 | 83.7% | 94.3% | 0% | n/a | 0 |
| C · + Gate 2.0 (full system) | 60 | 194 | 199 | 98.5% | 92.3% | 3.1% | 100% | 0 |
| R · rules-only (no AI) (all 60) | 60 | 194 | 36 | 100% | 18% | 82% | 0% | 0 |

A and B have no decision map, so Missing recall does not apply to them. All three AI systems read the same recorded model output; only the checks differ.

## Full system (C): tuning vs held-out split

| System | Briefs | Gold claims | Confirmed output | Precision | Recall | Abstention | Missing recall | Unsupported |
|---|---|---|---|---|---|---|---|---|
| C · tune | 42 | 141 | 149 | 100% | 95.7% | 1.4% | 100% | 0 |
| C · held-out | 18 | 53 | 50 | 94% | 83% | 7.5% | 100% | 0 |

## Full system (C) by category

| Category | Briefs | Gold claims | Confirmed output | Precision | Recall | Abstention | Missing recall | Unsupported |
|---|---|---|---|---|---|---|---|---|
| explicit | 10 | 65 | 65 | 96.9% | 89.2% | 4.6% | 100% | 0 |
| vague | 10 | 0 | 1 | 100% | n/a | n/a | 100% | 0 |
| hinglish | 10 | 41 | 41 | 97.6% | 92.7% | 0% | 100% | 0 |
| negation | 8 | 24 | 26 | 100% | 95.8% | 4.2% | 100% | 0 |
| optional | 6 | 15 | 20 | 100% | 100% | 0% | 100% | 0 |
| past_example | 6 | 14 | 11 | 100% | 78.6% | 14.3% | 100% | 0 |
| conflict | 4 | 7 | 6 | 100% | 85.7% | 0% | 100% | 0 |
| adversarial | 6 | 28 | 29 | 100% | 100% | 0% | 100% | 0 |

## Full system (C) by language

| Language | Briefs | Gold claims | Confirmed output | Precision | Recall | Abstention | Missing recall | Unsupported |
|---|---|---|---|---|---|---|---|---|
| en | 41 | 135 | 142 | 98.6% | 93.3% | 3.7% | 100% | 0 |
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
| en-08 | withheld | features | "a pricing table" → pricing table |
| en-08 | withheld | definition_of_done | "The site is done when it is live on launchapp.in and the signup form sends leads to our Google Sheet" |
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

## Reply Loop 2.0: update detection on reply threads

Dataset: 20 multi-message threads (eval/threads.ts), 14 labelled client updates, 6 trap threads where no update may be proposed, 6 held out. Recorded live: 20 of 20. Labels reviewed by a human: 20 of 20.

**Precision** = proposals that match a labelled update / all proposals. **Recall** = labelled updates proposed / all labelled updates. **Silent overwrites** = old and new answer both present and one of them Confirmed before the freelancer applied anything (must be 0). **Applied correctly** = after one click the new value is Confirmed (or the dropped item is out). **Blocked** = proposals whose new quote did not pass verification, so they cannot be applied yet.

| Slice | Threads | Gold updates | Proposals | Precision | Recall | Silent overwrites | Applied correctly | Blocked by the Gate | Traps clean |
|---|---|---|---|---|---|---|---|---|---|
| C · full system (recorded threads) | 20 | 14 | 13 | 100% | 92.9% | 0 | 13 | 0 | 6 of 6 |
| C · held-out | 6 | 4 | 4 | 100% | 100% | 0 | 4 | 0 | 2 of 2 |
| R · rules-only (all threads) | 20 | 14 | 9 | 100% | 64.3% | 0 | 4 | 5 | 6 of 6 |
| R · held-out | 6 | 4 | 3 | 100% | 75% | 0 | 1 | 2 | 2 of 2 |

Rules-only by language: en 100% / 57.1%, hinglish 100% / 60%, hi 100% / 100% (precision / recall).

Not a blind test for Devanagari: th-11 and th-12 were written before the Hindi number, money and cue words were added (same session, same author).

| Thread | System | Kind | Decision | Detail |
|---|---|---|---|---|
| th-14 | C | missed | features\|pages.list\|blog | reinclude /blog/ |
| th-05 | R | missed | pages.list | remove /service/ |
| th-07 | R | missed | transactions\|features\|payment | remove /pay/ |
| th-09 | R | missed | design.style | replace /light/ |
| th-10 | R | missed | transactions\|features\|payment | remove /pay\|razorpay/ |
| th-14 | R | missed | features\|pages.list\|blog | reinclude /blog/ |

## Multilingual set: Hindi, Marathi, Tamil

Dataset: 30 requests (eval/multilingual.ts): 10 Hindi (Devanagari), 10 Marathi, 10 Tamil; 89 gold-eligible claims, 9 held out. Recorded live: 30 of 30. Labels reviewed by a human: 10 of 30.

Honesty notes: requests and labels were drafted with an AI coding assistant; the Marathi and Tamil text has not been checked by a native speaker yet. The rule lexicons for these languages were written by the same author shortly before these cases, so rules-only numbers here are not a blind test; the held-out rows are the fairer read.

| Slice | Briefs | Gold claims | Confirmed output | Precision | Recall | Abstention | Missing recall | Unsupported |
|---|---|---|---|---|---|---|---|---|
| C · full system (recorded) | 30 | 89 | 92 | 94.6% | 92.1% | 2.2% | 100% | 0 |
| C · held-out | 9 | 33 | 33 | 87.9% | 84.8% | 3% | 100% | 0 |
| C · Hindi (Devanagari) | 10 | 30 | 33 | 90.9% | 90% | 0% | 100% | 0 |
| C · Marathi | 10 | 32 | 31 | 96.8% | 93.8% | 3.1% | 100% | 0 |
| C · Tamil | 10 | 27 | 28 | 96.4% | 92.6% | 3.7% | 100% | 0 |
| R · rules-only (all 30) | 30 | 89 | 27 | 100% | 30.3% | 69.7% | 0% | 0 |
| R · held-out | 9 | 33 | 5 | 100% | 15.2% | 84.8% | 0% | 0 |
| R · Hindi (Devanagari) | 10 | 30 | 8 | 100% | 26.7% | 73.3% | 0% | 0 |
| R · Marathi | 10 | 32 | 11 | 100% | 34.4% | 65.6% | 0% | 0 |
| R · Tamil | 10 | 27 | 8 | 100% | 29.6% | 70.4% | 0% | 0 |



| Case | System | Kind | Decision | Quote |
|---|---|---|---|---|
| hi-m01 | C | missed | transactions\|features | "ऑनलाइन अपॉइंटमेंट बुक कर सकें" |
| hi-m01 | C | wrong_confirmed | booking.calendar | "मरीज़ ऑनलाइन अपॉइंटमेंट बुक कर सकें" |
| hi-m06 | C | missed | pages.list | "होम, मेनू, ऑर्डर और संपर्क" |
| hi-m06 | C | wrong_confirmed | pages.list | "ऑर्डर" |
| hi-m09 | C | missed | features\|pages.list | "ब्लॉग नहीं चाहिए" |
| hi-m09 | C | wrong_confirmed | features | "ब्लॉग नहीं चाहिए" |
| mr-06 | C | withheld | pages.count | "नवीन वेबसाइटमध्ये फक्त 3 पाने हवीत" |
| mr-09 | C | missed | features\|pages.list | "ब्लॉग नको" |
| mr-09 | C | wrong_confirmed | blog.writer | "ब्लॉग नको" |
| ta-08 | C | withheld | domain_hosting | "டொமைன் மற்றும் ஹோஸ்டிங்கை நீங்களே வாங்குங்கள்" |
| ta-09 | C | missed | transactions\|features | "முன்பதிவு வசதி வேண்டாம்" |
| ta-09 | C | wrong_confirmed | booking.calendar | "முன்பதிவு வசதி வேண்டாம்" |

## Blind set: 10 real client messages

Dataset: 10 messages the team leader supplied from real client chats, anonymised by them (eval/blind.ts); 23 gold-eligible claims. Recorded live: 10 of 10. Labels reviewed by a human: 0 of 10.

The labels were committed before the system was ever run on these messages (see the git history).

First run, before any fix (the blind number): precision 83.3%, recall 73.9%, unsupported 0, Missing recall 100% (30 confirmed lines, commit 7cd8450).
That run found 5 bugs, fixed in the next commit: "about 6-7 pages": "about" was taken as the About page; "6-7" (pages) was taken as a deadline; "next month" was taken as a firm deadline with no date; "maybe 12-15k" was taken as a firm budget; "table booking rehne do" was not read as dropping the booking, so it stayed confirmed. The numbers below are after those fixes, so they are no longer blind.

| Slice | Briefs | Gold claims | Confirmed output | Precision | Recall | Abstention | Missing recall | Unsupported |
|---|---|---|---|---|---|---|---|---|
| C · full system (after the fixes) | 10 | 23 | 26 | 100% | 73.9% | 17.4% | 100% | 0 |
| R · rules-only | 10 | 23 | 5 | 100% | 4.3% | 95.7% | 0% | 0 |

| Case | System | Kind | Decision | Quote |
|---|---|---|---|---|
| bl-01 | C | missed | features | "appointment inquiry" |
| bl-05 | C | withheld | features\|goal | "whatsapp pe lead aani chahiye" |
| bl-06 | C | withheld | features | "एडमिशन फॉर्म" |
| bl-06 | C | withheld | pages.list\|features | "फोटो गैलरी" |
| bl-06 | C | withheld | pages.list\|features | "टीचर्स की जानकारी" |
| bl-08 | C | missed | content.logo.owner | "logo abhi ban raha hai designer se" |

## Blind set 2: re-measure on 10 new real client messages

Dataset: 10 new messages from real client chats, supplied after the fixes from set 1 were merged; 40 gold-eligible claims. Recorded live: 10 of 10. Labels reviewed by a human: 0 of 10.

The labels were committed before the first run, and this is that first run: nothing was changed between the run and this report, so it is a blind number for the fixed system.

| Slice | Briefs | Gold claims | Confirmed output | Precision | Recall | Abstention | Missing recall | Unsupported |
|---|---|---|---|---|---|---|---|---|
| C · full system (first run, blind) | 10 | 40 | 42 | 95.2% | 85% | 10% | 100% | 0 |
| R · rules-only | 10 | 40 | 6 | 100% | 15% | 85% | 0% | 0 |

| Case | System | Kind | Decision | Quote |
|---|---|---|---|---|
| b2-02 | C | wrong_confirmed | ordering.delivery | "order whatsapp pe hi lenge" |
| b2-04 | C | missed | features\|pages.list\|goal | "property listing site" |
| b2-07 | C | withheld | pages.list\|features | "menu pdf hai mere paas wahi upload krni hai" |
| b2-07 | C | withheld | features | "swiggy zomato ke links lagane hain" |
| b2-07 | C | withheld | transactions\|features | "no direct ordering on site" |
| b2-07 | C | withheld | content.logo.owner | "logo mil gaya purana wala hi use kr lenge" |
| b2-08 | C | wrong_confirmed | design.style | "formal, minimal website" |
| b2-10 | C | missed | platform | "our wordpress site" |

Scope: 60 briefs are a workable test, not proof of general reliability (plan 14.2).
