import { expect, test } from "@playwright/test";

/**
 * Improvement 2 end to end: a Hindi request gives questions in Hindi (Devanagari),
 * the brief stays in English with the client's own words as the receipt, and the
 * chosen language survives a reload.
 */

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => sessionStorage.clear());
});

test("Hindi request: questions in Hindi, brief in English, language kept on reload", async ({ page, isMobile }) => {
  await page.locator("#req").fill("मुझे अपनी बेकरी के लिए वेबसाइट चाहिए। होम, गैलरी और संपर्क पेज चाहिए। बजट 20 हज़ार है, जल्दी से जल्दी चाहिए।");
  await page.getByRole("button", { name: /Build the brief/ }).click();
  // typed text runs rules-only in E2E (no AI key): a partial analysis, never a readiness score
  await expect(page.getByText(/Partial analysis/).first()).toBeVisible();

  // the brief is English; the client's Devanagari words are the receipt
  await page.getByRole("tab", { name: /Brief/ }).click();
  const items = page.getByRole("textbox", { name: "Brief item text" });
  const values = () => items.evaluateAll((els) => els.map((e) => (e as HTMLTextAreaElement).value));
  await expect.poll(values).toContain('Deadline — "जल्दी से जल्दी" is not a date');
  expect((await values()).some((v) => v.startsWith("Budget — "))).toBe(true);

  // questions start in Hindi
  await page.getByRole("tab", { name: /Questions/ }).click();
  const picker = page.getByTestId("question-lang");
  await expect(picker.getByRole("radio", { name: "हिन्दी" })).toHaveAttribute("aria-checked", "true");
  await expect(picker).toContainText("Client writes in Hindi");
  const preview = page.getByRole("region", { name: "Message preview" });
  await expect(preview).toContainText("नमस्ते!");
  await expect(preview).toContainText('"जल्दी से जल्दी"');

  // switch to English and to Tamil
  await picker.getByRole("radio", { name: "English" }).click();
  await expect(preview).toContainText("Hi! Thanks for the details");
  await picker.getByRole("radio", { name: "தமிழ்" }).click();
  await expect(preview).toContainText("வணக்கம்!");

  // an edit in Tamil stays in Tamil and does not touch the English text
  const first = page.getByLabel("Question 1");
  await first.fill("சோதனை கேள்வி?");
  await expect(preview).toContainText("சோதனை கேள்வி?");
  await picker.getByRole("radio", { name: "English" }).click();
  await expect(first).not.toHaveValue("சோதனை கேள்வி?");

  // the choice survives a reload
  await picker.getByRole("radio", { name: "मराठी" }).click();
  await page.reload();
  if (isMobile) await page.getByRole("tab", { name: "Analysis" }).click().catch(() => {});
  await page.getByRole("tab", { name: /Questions/ }).click();
  await expect(page.getByTestId("question-lang").getByRole("radio", { name: "मराठी" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("region", { name: "Message preview" })).toContainText("नमस्कार!");
});
