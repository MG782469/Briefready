# Usability test: 3 users (plan 16; Round 3)

**Status: run on 14 Dec 2026** on the deployed site, with 3 participants. The results below are as reported by the moderator. Nothing was estimated or filled in.

## Who took part

Three people who quote for client work. Their roles and experience are listed in the results. Names are not recorded.

## Setup

- Live link, on each participant's own laptop, with a phone check in at least one session.
- The moderator said only this: *"This tool turns a client's message into a project brief. Please think aloud. I'm testing the tool, not you."*
- No help was given. If someone was stuck for 60 seconds, the moderator noted it and moved on.

## Tasks as run

| # | Task (read aloud) | Success means |
|---|---|---|
| T1 | "Make a brief from this client message" (Hinglish cafe message) | Reaches the review |
| T2 | "Is this project ready to quote? Why not?" | Points to the verdict and names a blocker |
| T3 | "Show me where the client said each confirmed detail." | Finds the client's words for a Confirmed item |
| T4 | "Send the client your questions." | Copies the questions for WhatsApp or email |
| T5 | New request: *"I need a website with 5 pages. I do not want online payments. My previous website cost Rs 20,000."* | Reads the brief: no payments, old cost not taken as budget |
| T6 | "The client replied: *Actually make it 3 pages. Also add a gallery page.* Update the brief." | Applies the update; can say what changed |
| T7 | "Add your own item to the brief, then export it." | Item labelled "added by you"; brief exported |
| T8 | "Get the client to sign off before you quote." (moderator plays the client on a second phone) | Creates the link; the client view shows yes / change and the WhatsApp reply |
| T9 | "The client now writes: *Ek page aur add kar do, testimonials ke liye.*" | Adds the reply and sees what it changes |
| T10 | "This client writes in Hindi. Send them your questions." | Questions in Hindi, ready for WhatsApp |

**Measures for each task:** done (yes / with a hint / no), time on task in seconds, and the participant's words.

**After the tasks:** four ratings from 1 to 5, then the question *"What would stop you from using this tomorrow?"*
- Q1: I would trust a Confirmed item without re-reading the client's message.
- Q2: The questions were ones I would actually send.
- Q3: I understood why something was Unclear or Missing.
- Q4: I would use this before quoting a real client.

## Results

| | P1 | P2 | P3 |
|---|---|---|---|
| Role, experience | Freelance web developer, 2 yrs | Designer, 1.5 yrs | CS student and freelance developer, 2 yrs |
| Device | Mobile and desktop | Desktop | Desktop, plus a phone check |
| T1 | yes, 12 s | yes, 14 s | yes, 11 s |
| T2 | yes, 18 s | yes, 16 s | yes, 15 s |
| T3 | **hint**, 35 s: "hover works on desktop, menu/contact shown under unclear in review" | yes, 20 s: "inspected evidence highlights and settled image item" | **hint**, 38 s: "saw client m1 quotes and inspect button, hover wording isn't mobile-friendly" |
| T4 | yes, 20 s | yes, 19 s: "checked ranked questions and language selector" | yes, 18 s |
| T5 | yes, 15 s | yes, 14 s: "old Rs 20,000 project cost flagged as prior project, not current budget" | yes, 13 s |
| T6 | yes, 22 s: "had to click apply update for v2 change" | yes, 24 s: "5 pages to 3 pages conflict flagged until update applied" | yes, 20 s: "applied pending update to settle 3 pages" |
| T7 | yes, 18 s: "added note in brief, exported .md and print view" | **hint**, 42 s: "notes added in brief but didn't show in print preview" | yes, 17 s: "exported markdown brief and checked scope link" |
| T8 | yes, 25 s: "opened sign-off link and checked client view" | yes, 20 s: "client sign-off screen showed yes/change and whatsapp reply" | yes, 22 s: "tested scope link view with client actions" |
| T9 | yes, 16 s: "added testimonials page in m3 and saw v3 update" | yes, 15 s: "new page reply created v3 and updated page question" | yes, 24 s: "added extra page via reply and checked version history" |
| T10 | yes, 19 s: "hindi bakery message generated hindi questions and whatsapp copy" | yes, 17 s: "tested hindi bakery prompt and verified hindi question options" | yes, 16 s: "ran hindi bakery request and reviewed hindi whatsapp text" |
| Q1–Q4 | 4, 4, 4, 4 | 4, 4, 4, 3 | 4, 4, 4, 4 |
| Biggest problem | Extra page additions (gallery, testimonials) stay under Unclear ("Is that the full list?") instead of settling pages, and custom brief notes appear in .md export but not in the print/PDF scope view. | Even after the client specifies pages (gallery, testimonials) or says no online payments, critical areas stay open until all follow-ups are answered, which can feel slow for small projects. | Landing box and brief builder share similar entry points, and print view omits custom notes added in the brief. |
| Quote | "The receipt and version history make sense before quoting, though extra pages and custom notes could be clearer." | "Good that it catches vague terms and old budgets, just needs smoother handling when scope changes mid-chat." | "Catching 'thoda kam' and prior-project amounts before quoting is genuinely useful, especially for WhatsApp clients." |

**Summary**
- **Tasks:** 30 attempts. 27 were done without help, 3 needed a hint (T3 twice, T7 once), and none failed.
- **Time:** median time per task was 18.5 s (P1), 18 s (P2) and 17.5 s (P3).
- **Ratings (mean):** Q1 trust 4.0, Q2 questions 4.0, Q3 understanding 4.0, Q4 would use 3.7.
- **Limits:** three people and one moderator. This is a usability check, not a statistical result.

## What we changed because of it

| Finding | How many | Change | Commit |
|---|---|---|---|
| The freelancer's own note was in the `.md` export but not in the sign-off print/PDF view | 3 of 3 | Notes in *To be confirmed* now go to the client page under *Still to agree*, and the PDF prints that list (a closed `<details>` was never printed). Covered by a unit test and an E2E test. | `a13fe54` |
| "Hover a brief item" does not fit phones | 2 of 3 | Touch screens now say *"Tap a brief item to see the client's exact words"*; desktops keep the hover hint. | `a13fe54` |
| Pages stay Unclear ("Is that the full list?") after the client names pages, and critical areas stay open until follow-ups are answered | 2 of 3 | **Changed.** A list of named pages still does not say it is complete, so the page list still needs someone's words. Now (1) a client reply that closes the list ("Yes, that's the full list", "Haan bas yahi pages", "हाँ, बस इतने ही पेज") settles it, with that sentence as the receipt; and (2) **Agreed with the client elsewhere?** on the Review card settles any open critical decision in one step: how it was agreed and what, marked *confirmed by you* with the date, counted apart in the verdict, with Undo. Covered by unit and E2E tests; not re-tested with users yet. | `f5ce0d5`, `f0f986b` |
| The landing box and the brief builder feel like two entry points | 1 of 3 | **Changed.** The paste box is marked *Start here*. The example card is titled *Example: what you get back*, marked *Read-only*, and its button says *Try this example*. | `ae21fb0` |
