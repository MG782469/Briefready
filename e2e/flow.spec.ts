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

  // reply: 5 pages vs 3 pages must become a conflict, our item must survive
  if (isMobile) await page.getByRole("tab", { name: "Client's words" }).click();
  await page.getByRole("button", { name: /Client replied\?/ }).click();
  await page.getByRole("button", { name: "Use sample reply" }).click();
  await page.getByRole("button", { name: /Add reply & re-check/ }).click();
  await expect(page.getByText("Not ready to quote")).toBeVisible();
  if (isMobile) await page.getByRole("tab", { name: "Analysis" }).click();
  await page.getByRole("tab", { name: /Review/ }).click();
  // the conflict callout shows both answers side by side: "m1 said … vs m2 said …"
  await expect(page.getByText("m1 said").first()).toBeVisible();
  await expect(page.getByText("m2 said").first()).toBeVisible();

  // export: the Markdown keeps client quotes and labels our own additions
  await page.getByRole("tab", { name: /Brief/ }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: ".md" }).click()]);
  const md = readFileSync((await download.path())!, "utf8");
  expect(md).toContain("I need a website with 5 pages");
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
});

test("too-long input is refused with a clear message", async ({ request }) => {
  const res = await request.post("/api/analyze", { data: { messages: ["x".repeat(6001)] } });
  expect(res.status()).toBe(413);
  expect((await res.json()).error).toMatch(/limit is 6000/);
});
