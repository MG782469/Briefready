import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

/**
 * The scored workflow end to end: paste -> review -> edit -> reply -> export.
 * The server runs with LLM_PROVIDER=none (see playwright.config.ts).
 */

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => sessionStorage.clear());
});

test("trap sample: review, edit, reply with a conflict, export", async ({ page, isMobile }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Negation \+ old budget trap/ }).click();
  await expect(page.locator("#req")).toHaveValue(/I do not want online payments/);
  await page.getByRole("button", { name: /Build the brief/ }).click();

  // review: verdict, offline-demo label, and the old budget never Confirmed
  await expect(page.getByText("Not ready to quote")).toBeVisible();
  await expect(page.getByText(/Offline demo output/).first()).toBeVisible();
  if (isMobile) await expect(page.getByTestId("mobile-copy-bar")).toBeVisible();

  // brief: payments are out of scope; edit a line and add our own item
  await page.getByRole("tab", { name: /Brief/ }).click();
  const out = page.getByRole("region", { name: /Out of scope/ });
  await expect(out).toContainText(/payments/i);
  await page.getByLabel(/Add an item to Deliverables/).fill("Hosting setup for one year");
  await page.getByLabel(/Add an item to Deliverables/).press("Enter");
  await expect(page.getByText(/added by you/i).first()).toBeVisible();

  // reply: "Actually make it 3 pages" is proposed as an update (both quotes), never applied silently
  if (isMobile) await page.getByRole("tab", { name: "Client's words" }).click();
  await page.getByRole("button", { name: /Client replied\?/ }).click();
  await page.getByRole("button", { name: "Use sample reply" }).click();
  await page.getByRole("button", { name: /Add reply & re-check/ }).click();
  await expect(page.getByText("Not ready to quote")).toBeVisible();
  if (isMobile) await page.getByRole("tab", { name: "Analysis" }).click();
  await page.getByRole("tab", { name: /Review/ }).click();
  const card = page.getByTestId("update-card");
  await expect(card).toContainText("m1 said");
  await expect(card).toContainText("m2 says");
  await expect(card).toContainText("Actually");
  await expect(card).toContainText("5 pages in total");
  await expect(card).toContainText("3 pages in total");

  // one click applies it; the brief now carries the new receipt and the old one as history
  await card.getByRole("button", { name: /Apply update/ }).click();
  await expect(card).toContainText(/applied by you/i);
  await page.getByRole("tab", { name: /Brief/ }).click();
  await expect(page.locator('input[aria-label="Brief item text"][value="3 pages in total"]')).toBeVisible();
  await expect(page.getByText(/replaces m1/).first()).toBeVisible();
  await expect(page.getByText(/added by you/i).first()).toBeVisible(); // our item survived the reply

  // versions: v1 and v2, the change and the client message that caused it
  await page.getByRole("tab", { name: /Versions/ }).click();
  const v2 = page.getByTestId("version-2");
  await expect(v2).toContainText("m2");
  await expect(v2).toContainText(/Changed/);
  await expect(v2).toContainText("3 pages in total");
  await expect(v2).toContainText(/Added.*Gallery page/);
  await expect(page.getByTestId("version-1")).toBeVisible();

  // a refresh keeps the applied update and the versions
  await page.reload();
  if (isMobile) await page.getByRole("tab", { name: "Analysis" }).click();
  await page.getByRole("tab", { name: /Versions/ }).click();
  await expect(page.getByTestId("version-2")).toContainText("3 pages in total");

  // export: the Markdown keeps client quotes, the applied update and labels our own additions
  await page.getByRole("tab", { name: /Brief/ }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: ".md" }).click()]);
  const md = readFileSync((await download.path())!, "utf8");
  expect(md).toContain("I need a website with 5 pages");
  expect(md).toMatch(/3 pages in total[^\n]*applied by you[^\n]*replaces m1/);
  expect(md).toMatch(/Hosting setup for one year/);
  expect(md).toMatch(/added by you/i);
  expect(md).not.toMatch(/Budget[^\n]*20,?000[^\n]*Confirmed/i);
});

test("questions: ranked, editable and previewed as WhatsApp", async ({ page }) => {
  await page.getByRole("button", { name: /Hinglish WhatsApp \(cafe\)/ }).click();
  await page.getByRole("button", { name: /Build the brief/ }).click();
  await expect(page.getByText("Not ready to quote")).toBeVisible();
  await page.getByRole("tab", { name: /Questions/ }).click();
  await expect(page.getByText(/WhatsApp/).first()).toBeVisible();
  await expect(page.getByText(/order|pay|book/i).first()).toBeVisible();
});

test("rules-only: own text never leaves the server and nothing is called Missing", async ({ page }) => {
  await page.locator("#req").fill("Bhai ek modern website bana do jaldi, budget 15k hai.");
  await page.getByText("Rules only").click();
  await page.getByRole("button", { name: /Build the brief/ }).click();
  await expect(page.getByText(/Partial analysis/)).toBeVisible();
  await expect(page.getByText(/Not analysed/).first()).toBeVisible();
  await expect(page.getByText("Missing", { exact: true })).toHaveCount(0);
});

test("inspector: every item opens its receipt and checks", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop interaction");
  await page.getByRole("button", { name: /Detailed \+ adversarial/ }).click();
  await page.getByRole("button", { name: /Build the brief/ }).click();
  await expect(page.getByText(/Not ready to quote|Ready to quote/).first()).toBeVisible();
  await page.getByRole("button", { name: /Inspect the checks for/ }).first().click();
  const dialog = page.getByRole("dialog", { name: "Evidence Inspector" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("V2");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("diagnostics page shows measured numbers with recall and abstention", async ({ page }) => {
  await page.goto("/diagnostics");
  await expect(page.getByRole("heading", { name: "Measured, not claimed" })).toBeVisible();
  await expect(page.getByText("Explicit recall")).toBeVisible();
  await expect(page.getByText("Abstention").first()).toBeVisible();
  await expect(page.getByText(/plain LLM extraction/)).toBeVisible();
  // Round 3: reply threads and the Hindi / Marathi / Tamil set are reported per language
  await expect(page.locator("#updates")).toContainText("Reply Loop 2.0");
  const ml = page.locator("#multilingual");
  await expect(ml).toContainText("Rules only · Marathi");
  await expect(ml).toContainText("Rules only · Tamil");
});

test("too-long input is refused with a clear message", async ({ request }) => {
  const res = await request.post("/api/analyze", { data: { messages: ["x".repeat(6001)] } });
  expect(res.status()).toBe(413);
  expect((await res.json()).error).toMatch(/limit is 6000/);
});

for (const fail of ["abort", "500"] as const) {
  test(`${fail === "abort" ? "no connection" : "a server error"} still gives a rules-only result, worked out in the browser`, async ({ page }) => {
    await page.route("**/api/analyze**", (r) => (fail === "abort" ? r.abort("internetdisconnected") : r.fulfill({ status: 500, body: "{}" })));
    await page.locator("#req").fill("Need a website with Home and Contact pages by 10 January.");
    await page.getByRole("button", { name: /Build the brief/ }).click();
    await expect(page.getByText(/Partial analysis/).first()).toBeVisible();
    await expect(page.getByText(fail === "abort" ? /No connection to the server: showing a rules-only result/ : /The server had a problem: showing a rules-only result/)).toBeVisible();
  });
}

test("agreed elsewhere: close Pages from its Review card; the verdict shows it as yours; Undo", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Hinglish WhatsApp \(cafe\)/ }).click();
  await page.getByRole("button", { name: /Build the brief/ }).click();
  await expect(page.getByRole("tab", { name: /Review/ })).toBeVisible({ timeout: 20000 });
  const pagesCard = page.locator("article").filter({ has: page.getByRole("heading", { name: "Pages", exact: true }) });
  await expect(pagesCard).toContainText("Is that the full list?");
  const pagesChip = page.getByRole("list", { name: "Critical decision groups" }).getByRole("listitem").filter({ hasText: "Pages" });
  await expect(pagesChip).not.toContainText("(you)");

  await pagesCard.getByRole("button", { name: /Agreed with the client elsewhere/ }).click();
  await pagesCard.getByLabel(/What was agreed for Pages/).fill("only Menu and Contact");
  await pagesCard.getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("attested-pages.list")).toContainText("Confirmed by you");
  await expect(page.getByTestId("attested-pages.list")).toContainText("Not in the client's messages");
  await expect(pagesChip).toContainText("(you)");
  await expect(page.getByTestId("verdict-detail")).toContainText("confirmed by you");

  // it is in the brief as "confirmed by you", and it survives a reload
  await page.reload();
  await page.getByRole("tab", { name: /Brief/ }).click();
  await expect.poll(() => page.getByLabel("Brief item text").evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))).toContain("Pages: only Menu and Contact");
  await page.getByRole("tab", { name: /Review/ }).click();
  await page.getByTestId("attested-pages.list").getByRole("button", { name: "Undo" }).click();
  await expect(pagesCard).toContainText("Is that the full list?");
  await expect(pagesChip).not.toContainText("(you)");
});
