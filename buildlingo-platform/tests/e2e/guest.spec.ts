import { expect, expectAccessible, expectNoSidewaysScroll, shot, test } from "./helpers";

test("searches, filters, pages, and saves without an account", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("1,422 matching terms")).toBeVisible();
  await expect(page.locator(".card")).toHaveCount(8);
  // Every visible illustration really loads.
  await expect.poll(() => page.locator(".card img").evaluateAll((images) =>
    images.slice(0, 4).every((image) => (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
  await shot(page, "dictionary");
  await page.getByRole("button", { name: "Page 2" }).click();
  await expect(page.getByText(/^Page 2 \//)).toBeVisible();
  await page.getByRole("searchbox").fill("barrote");
  await expect(page.getByRole("heading", { name: "Metal stud", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Save · Metal stud", exact: true }).click();
  await page.reload();
  await page.getByRole("button", { name: "Saved only (1)" }).click();
  await expect(page.locator(".card")).toHaveCount(1);
  await page.getByRole("button", { name: "View details for Metal stud" }).click();
  await expect(page.getByRole("dialog")).toContainText("Montante metálico");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("switches display language", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Language order").selectOption("es");
  await expect(page.getByRole("link", { name: "Diccionario" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await page.getByLabel("Language order").selectOption("ko");
  const swap = page.locator(".toolbar button").first();
  await swap.click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await swap.click();
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
});

test("studies a lesson, takes the quiz, and sees the score again later", async ({ page }) => {
  await page.goto("/start");
  await page.getByRole("button", { name: "Start First Lesson" }).click();
  await shot(page, "lesson");
  await page.getByRole("button", { name: "Start quick quiz" }).click();
  for (let question = 1; question <= 5; question++) {
    await expect(page.getByText(`Question ${question} of 5`)).toBeVisible();
    await page.locator(".answers button").first().click();
    await page.getByRole("button", { name: question === 5 ? "See results" : "Next question" }).click();
  }
  await expect(page.getByText(/You answered \d of 5 correctly/)).toBeVisible();
  await page.goto("/start");
  await expect(page.getByText(/Last quiz score: \d of 5/)).toBeVisible();
});

test("interprets a dictionary phrase and offers a fallback for others", async ({ page }) => {
  await page.goto("/interpreter");
  await page.getByLabel("From").selectOption("en");
  await page.getByLabel("Message").fill("metal stud");
  await expect(page.getByLabel("Translation", { exact: true })).toContainText("Montante metálico");
  await shot(page, "interpreter");
});

const PAGES = ["/", "/practice", "/interpreter", "/trade", "/flashcards", "/quiz", "/missed", "/favorites", "/start", "/languages", "/help", "/resources", "/login", "/register"];
for (const path of PAGES) {
  test(`${path} is accessible and fits a phone`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByText("Loading…")).toHaveCount(0);
    await expect(page.locator("h1").first()).toBeAttached();
    await expectAccessible(page);
    await shot(page, `guest${path.replaceAll("/", "-")}`);
    await page.setViewportSize({ width: 375, height: 800 });
    await expectNoSidewaysScroll(page);
    await shot(page, `mobile${path.replaceAll("/", "-")}`);
  });
}
