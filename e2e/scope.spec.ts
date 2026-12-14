import { expect, test, type Browser, type Page } from "@playwright/test";

/**
 * Scope Lock end to end: the freelancer sends a sign-off link, the client ticks every line on a
 * phone, the reply code comes back, the scope locks, and a later message is labelled against it.
 * The server runs with LLM_PROVIDER=none (offline demo output for the samples).
 */

async function trapBrief(page: Page) {
  await page.goto("/");
  await page.evaluate(() => sessionStorage.clear());
  await page.goto("/");
  await page.getByRole("button", { name: /Negation \+ old budget trap/ }).click();
  await expect(page.locator("#req")).toHaveValue(/I do not want online payments/);
  await page.getByRole("button", { name: /Build the brief/ }).click();
  await expect(page.getByText("Not ready to quote")).toBeVisible();
}

/** The client opens the link on a phone, answers every line and returns the WhatsApp text. */
async function clientAnswers(browser: Browser, link: string, answers: ("y" | "c")[], note?: string) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const c = await ctx.newPage();
  await c.goto(link);
  await expect(c.getByTestId("scope-line-1")).toBeVisible();
  await expect(c.getByTestId("scope-line-1")).toContainText("You said:");
  for (const [i, a] of answers.entries()) {
    const line = c.getByTestId(`scope-line-${i + 1}`);
    await line.getByRole("button", { name: a === "y" ? /Yes, right/ : /Change/ }).click();
    if (a === "c" && note) await line.getByPlaceholder(/What should change/).fill(note);
  }
  // a refresh keeps the ticks
  await c.reload();
  await expect(c.getByText(`${answers.length} of ${answers.length} answered`, { exact: false })).toBeVisible();
  const href = await c.getByRole("link", { name: /Send reply on WhatsApp/ }).getAttribute("href");
  await ctx.close();
  expect(href).toMatch(/^https:\/\/wa\.me\/\?text=/);
  return decodeURIComponent(href!.split("text=")[1]);
}

test("scope lock: sign-off on a phone, lock, then a later message is a change request", async ({ page, browser, isMobile }) => {
  test.skip(isMobile, "the freelancer side runs on desktop; the client side always runs on a phone context");
  await trapBrief(page);
  await page.getByRole("tab", { name: /Brief/ }).click();
  await page.getByRole("button", { name: /Create sign-off link/ }).click();
  const link = await page.getByLabel("Sign-off link").inputValue();
  expect(new URL(link).pathname).toBe("/scope");
  expect(new URL(link).search).toBe(""); // the brief is only in the #fragment, never sent to a server

  const reply = await clientAnswers(browser, link, ["y", "y"]);
  expect(reply).toMatch(/Reply code: BR-[0-9a-z]{6}-YY/);

  // a wrong code is refused with a reason
  await page.getByLabel("Client's reply").fill("BR-000000-YY");
  await page.getByRole("button", { name: /Check reply/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: "version" })).toContainText(/different version/);

  await page.getByLabel("Client's reply").fill(`ok done\n${reply}`);
  await page.getByRole("button", { name: /Check reply/ }).click();
  await expect(page.getByTestId("scope-reply")).toContainText("5 pages in total");
  await page.getByRole("button", { name: /Lock scope \(2 of 2 lines\)/ }).click();
  await expect(page.getByTestId("scope-locked")).toContainText(/Scope locked · v1/);

  // the client writes again after the lock
  await page.getByRole("button", { name: /Client replied\?/ }).click();
  await page.getByRole("button", { name: "Use sample reply" }).click();
  await page.getByRole("button", { name: /Add reply & re-check/ }).click();
  await expect(page.getByText("Not ready to quote")).toBeVisible();
  await page.getByRole("tab", { name: /Review/ }).click();
  const check = page.getByTestId("scope-check");
  await expect(check).toContainText("Scope check against the locked scope (v1)");
  await expect(check.getByTestId("scope-finding-out_of_scope").filter({ hasText: "Gallery page" })).toContainText("Also add a gallery page");
  await expect(check.getByTestId("scope-finding-out_of_scope").filter({ hasText: "3 pages in total" })).toContainText(/locked line 1[\s\S]*I need a website with 5 pages/);

  // a refresh keeps the lock and the check
  await page.reload();
  await page.getByRole("tab", { name: /Review/ }).click();
  await expect(page.getByTestId("scope-check")).toContainText("Gallery page");
});

test("scope lock: a line marked for change stays out of the locked scope, with the client's note", async ({ page, browser, isMobile }) => {
  test.skip(isMobile, "the freelancer side runs on desktop; the client side always runs on a phone context");
  await trapBrief(page);
  await page.getByRole("tab", { name: /Brief/ }).click();
  await page.getByRole("button", { name: /Create sign-off link/ }).click();
  const link = await page.getByLabel("Sign-off link").inputValue();
  const reply = await clientAnswers(browser, link, ["c", "y"], "Make it 4 pages");
  expect(reply).toContain("1. ✏️ 5 pages in total → change: Make it 4 pages");
  await page.getByLabel("Client's reply").fill(reply);
  await page.getByRole("button", { name: /Check reply/ }).click();
  await expect(page.getByTestId("scope-reply")).toContainText("Make it 4 pages");
  await page.getByRole("button", { name: /Lock scope \(1 of 2 lines\)/ }).click();
  await page.getByRole("button", { name: /Show lines/ }).click();
  await expect(page.getByTestId("scope-locked")).toContainText("1 change request");
  await expect(page.getByTestId("scope-locked")).toContainText("Make it 4 pages");
});

test("scope page: a broken or cut link says so instead of failing", async ({ page }) => {
  await page.goto("/scope");
  await expect(page.getByRole("alert").filter({ hasText: "This link" })).toContainText("This link is incomplete");
  await page.goto("/scope#d=zNOT-A-REAL-SCOPE");
  await expect(page.getByRole("alert").filter({ hasText: "This link" })).toContainText("This link is incomplete");
});

test("scope lock: the freelancer's own note reaches the client page and its PDF", async ({ page, browser, isMobile }) => {
  test.skip(isMobile, "the freelancer side runs on desktop; the client side always runs on a phone context");
  await trapBrief(page);
  await page.getByRole("tab", { name: /Brief/ }).click();
  await page.getByLabel(/Add an item to To be confirmed/).fill("Hosting: I will suggest a plan on the call");
  await page.getByLabel(/Add an item to To be confirmed/).press("Enter");
  await page.getByRole("button", { name: /Create sign-off link/ }).click();
  const link = await page.getByLabel("Sign-off link").inputValue();

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const c = await ctx.newPage();
  await c.goto(link);
  const still = c.getByRole("region", { name: "Still to agree" });
  await still.getByText("Show them").click();
  await expect(still).toContainText("Hosting: I will suggest a plan on the call");
  // the print layout (Save as PDF) lists it too, without opening anything
  await c.reload();
  await c.emulateMedia({ media: "print" });
  await expect(c.getByRole("region", { name: "Still to agree" }).getByRole("listitem").filter({ hasText: "I will suggest a plan on the call" })).toBeVisible();
  await ctx.close();
});

test("scope lock with a PIN: the link opens only with the PIN, then signs off and locks as usual", async ({ page, browser, isMobile }) => {
  test.skip(isMobile, "the freelancer side runs on desktop; the client side always runs on a phone context");
  await trapBrief(page);
  await page.getByRole("tab", { name: /Brief/ }).click();
  await page.getByLabel("PIN (optional)").fill("12345");
  await expect(page.getByRole("button", { name: /Create sign-off link/ })).toBeDisabled();
  await page.getByRole("button", { name: "Make one" }).click();
  const pin = await page.getByLabel("PIN (optional)").inputValue();
  expect(pin).toMatch(/^\d{8}$/);
  await page.getByRole("button", { name: /Create sign-off link/ }).click();
  await expect(page.getByTestId("scope-pin-note")).toContainText(pin);
  const link = await page.getByLabel("Sign-off link").inputValue();
  expect(new URL(link).hash.startsWith("#d=p")).toBe(true);
  expect(link).not.toContain(pin);
  const wa = decodeURIComponent((await page.getByRole("link", { name: /Send on WhatsApp/ }).getAttribute("href"))!);
  expect(wa).toContain("protected with a PIN");
  expect(wa).not.toContain(pin);

  // the client sees nothing until the PIN is right
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const c = await ctx.newPage();
  await c.goto(link);
  await expect(c.getByRole("heading", { name: /protected with a PIN/ })).toBeVisible();
  await expect(c.getByTestId("scope-line-1")).toHaveCount(0);
  await c.getByLabel("PIN", { exact: true }).fill("00000000");
  await c.getByRole("button", { name: "Open the scope" }).click();
  await expect(c.getByRole("alert").filter({ hasText: "PIN" })).toContainText("does not open this link");
  await expect(c.getByTestId("scope-line-1")).toHaveCount(0);
  await c.getByLabel("PIN", { exact: true }).fill(pin);
  await c.getByRole("button", { name: "Open the scope" }).click();
  await expect(c.getByTestId("scope-line-1")).toContainText("You said:");
  await c.getByRole("button", { name: /Everything is right/ }).click();
  const href = await c.getByRole("link", { name: /Send reply on WhatsApp/ }).getAttribute("href");
  await ctx.close();

  // the reply code is the same as without a PIN, so the lock works as before
  await page.getByLabel("Client's reply").fill(decodeURIComponent(href!.split("text=")[1]));
  await page.getByRole("button", { name: /Check reply/ }).click();
  await page.getByRole("button", { name: /Lock scope/ }).click();
  await expect(page.getByTestId("scope-locked")).toContainText(/Scope locked · v1/);
});
