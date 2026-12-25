import { expect, expectAccessible, expectNoSidewaysScroll, PASSWORD, shot, signIn, test } from "./helpers";

test("a new student registers, keeps guest progress, and signs back in", async ({ page }) => {
  const email = `e2e-${Date.now()}@example.com`;
  await page.goto("/");
  await page.locator(".star").first().click();
  await page.goto("/register");
  await page.getByLabel("First name").fill("Test");
  await page.getByLabel("Last name").fill("Student");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "My Progress" })).toBeVisible();
  await page.getByRole("button", { name: "Add to my account" }).click();
  await expect(page.getByText("Progress added to your account.")).toBeVisible();
  await page.goto("/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await signIn(page, email);
  await page.goto("/favorites");
  await expect(page.locator(".card")).toHaveCount(1);
});

test("an instructor assigns a quiz, a student completes it, and feedback comes back", async ({ browser }) => {
  const title = `E2E ${Date.now()}`;
  const teacher = await (await browser.newContext()).newPage();
  const learner = await (await browser.newContext()).newPage();
  await signIn(teacher, "instructor@example.com");
  await teacher.goto("/instructor/assignments");
  await teacher.getByRole("button", { name: "New assignment" }).click();
  const dialog = teacher.getByRole("dialog");
  await dialog.getByLabel("Title").fill(title);
  await dialog.getByLabel("Questions").fill("2");
  await dialog.getByRole("checkbox", { name: "Ana" }).check();
  await dialog.getByRole("button", { name: "Assign" }).click();
  await expect(teacher.getByRole("link", { name: title })).toBeVisible();

  await signIn(learner, "ana@example.com");
  await learner.goto("/assignments");
  await learner.getByRole("article").filter({ hasText: title }).getByRole("link", { name: "Start" }).click();
  for (const next of ["Next question", "See results"]) {
    await learner.locator(".answers button").first().click();
    await learner.getByRole("button", { name: next }).click();
  }
  await expect(learner.getByText(/You answered \d of 2 correctly/)).toBeVisible();
  await learner.getByRole("link", { name: "Back to assignments" }).click();
  await expect(learner.getByRole("article").filter({ hasText: title })).toContainText("Completed");

  await teacher.getByRole("link", { name: title }).click();
  await expect(teacher.getByRole("row").filter({ hasText: "Ana" })).toContainText("Completed");
  await teacher.getByRole("row").filter({ hasText: "Ana" }).getByRole("link").click();
  await teacher.getByLabel("Write feedback").fill(`Good work on ${title}`);
  await teacher.getByRole("button", { name: "Send feedback" }).click();
  await expect(teacher.getByText(`Good work on ${title}`)).toBeVisible();
  await learner.goto("/progress");
  await expect(learner.getByText(`Good work on ${title}`)).toBeVisible();

  await teacher.goto("/instructor/assignments");
  await teacher.getByRole("link", { name: title }).click();
  await teacher.getByRole("button", { name: "Delete assignment" }).click();
  await teacher.getByRole("dialog").getByRole("button", { name: "Delete assignment" }).click();
  await expect(teacher.getByRole("heading", { name: "Assignments" })).toBeVisible();
  await expect(teacher.getByRole("link", { name: title })).toHaveCount(0);
});

test("an instructor builds an assessment whose answer key matches", async ({ page }) => {
  await signIn(page, "instructor@example.com");
  await page.goto("/handouts");
  await page.getByLabel("Print version").selectOption("mc-student");
  const questions = () => page.locator(".sheet > ol > li > strong").allTextContents();
  await expect(page.locator(".sheet > ol > li")).toHaveCount(10);
  const student = await questions();
  await expect(page.locator(".sheet")).not.toContainText("Answer key");
  await page.getByLabel("Print version").selectOption("mc-instructor");
  expect(await questions()).toEqual(student);
  await expect(page.locator(".sheet .answer-key li")).toHaveCount(10);
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#print-root .answer-key")).toBeVisible();
  await expect(page.locator("#root")).toBeHidden();
  await page.emulateMedia({ media: "screen" });
  await page.goto("/handouts/packs");
  await page.getByRole("checkbox").first().check();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download printable file" }).click();
  expect((await download).suggestedFilename()).toBe("BuildLingo_Print_Pack.html");
  await shot(page, "print-pack");
});

test("an administrator edits a card and resets it", async ({ page }) => {
  await signIn(page, "admin@example.com");
  await page.goto("/admin/cards");
  await page.getByLabel("Find a card").fill("chalk line");
  await page.locator(".options button").first().click();
  const definition = page.getByLabel("English definition");
  const original = await definition.inputValue();
  await definition.fill("Edited by the end-to-end test.");
  await page.getByRole("button", { name: "Save card" }).click();
  await expect(page.getByText("Card saved.")).toBeVisible();
  await shot(page, "admin-card-editor");
  await page.getByRole("button", { name: "Reset this card" }).click();
  await page.getByRole("button", { name: "Reset card" }).click();
  await expect(definition).toHaveValue(original);
});

test("an administrator adds, sees, and deletes a page section", async ({ page }) => {
  const text = `E2E section ${Date.now()}`;
  await signIn(page, "admin@example.com");
  await page.goto("/admin/site");
  await page.getByRole("combobox", { name: "Page", exact: true }).selectOption("resources");
  await page.getByRole("button", { name: "+ Heading" }).click();
  await page.getByRole("dialog").getByLabel("Heading").fill(text);
  await page.getByRole("button", { name: "Save section" }).click();
  const block = page.getByRole("article").filter({ hasText: text });
  await expect(block).toBeVisible();
  await page.goto("/resources");
  await expect(page.getByRole("heading", { name: text })).toBeVisible();
  await page.goto("/admin/site");
  await page.getByRole("combobox", { name: "Page", exact: true }).selectOption("resources");
  await block.getByRole("button", { name: "Delete" }).click();
  await expect(block).toHaveCount(0);
});

test("students cannot open staff pages or staff data", async ({ page }) => {
  await signIn(page, "luis@example.com");
  for (const path of ["/admin", "/instructor", "/handouts"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Not available" })).toBeVisible();
  }
  for (const path of ["admin/users/", "admin/overview/", "classroom/students/", "classroom/report.csv"]) {
    expect((await page.request.get(`/api/v1/${path}`)).status(), path).toBe(403);
  }
});

const PORTALS: Record<string, string[]> = {
  "ana@example.com": ["/progress", "/assignments", "/account"],
  "instructor@example.com": ["/instructor", "/instructor/assignments", "/handouts", "/handouts/packs"],
  "admin@example.com": ["/admin", "/admin/users", "/admin/roster", "/admin/cards", "/admin/site", "/admin/audit"],
};
for (const [email, paths] of Object.entries(PORTALS)) {
  test(`${email} pages are accessible and fit a phone`, async ({ page }) => {
    await signIn(page, email);
    for (const path of paths) {
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.goto(path);
      await expect(page.locator("main h1").first()).toBeVisible();
      await expect(page.getByText("Loading…")).toHaveCount(0);
      await shot(page, `portal${path.replaceAll("/", "-")}`);
      await expectAccessible(page);
      await page.setViewportSize({ width: 375, height: 800 });
      await expectNoSidewaysScroll(page);
    }
  });
}

test("five clicks on the logo open the admin area, or its sign-in where a password is required", async ({ page }) => {
  await signIn(page, "instructor@example.com");
  const logo = page.getByRole("link", { name: "BuildLingo home" });
  for (let i = 0; i < 5; i++) await logo.click();
  const signInPage = page.getByRole("heading", { name: "Admin sign in" });
  const overview = page.getByRole("heading", { name: "Admin Overview" });
  await expect(signInPage.or(overview)).toBeVisible();
  if (await signInPage.isVisible()) {
    await page.getByLabel("Email").fill("admin@example.com");
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("main").getByRole("button", { name: "Sign in" }).click();
  }
  await expect(overview).toBeVisible();
  await page.getByRole("link", { name: "Class Rosters" }).click();
  await expect(page.getByRole("heading", { name: "Class Rosters" })).toBeVisible();
});
