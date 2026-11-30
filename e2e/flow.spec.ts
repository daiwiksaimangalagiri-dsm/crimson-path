import { expect, test, type Page } from "@playwright/test";

// Full student flow on the free planner. The meaning model download is blocked here so the run is fast and
// offline-safe; the planner falls back to keyword matching (shared/rules.test.ts covers the rules themselves).
async function shot(page: Page, name: string) {
  for (const [w, h] of [[375, 812], [1280, 900]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(500); // resizing crosses the phone breakpoint and restarts the path animation
    await page.screenshot({ path: `e2e/.results/${name}-${w}.png`, fullPage: true });
  }
}

test("quiz, classes taken, build, chat change, saved roadmap", async ({ page }) => {
  test.setTimeout(90_000); // one long walk through the whole app, with screenshots at two sizes
  await page.route("**/huggingface.co/**", (r) => r.abort());
  await page.goto("/");

  await page.getByRole("textbox", { name: /What should we call you/ }).fill("Maya");
  await shot(page, "0-welcome");
  await page.getByRole("button", { name: /^Start/ }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("alert")).toHaveText("Pick one to continue.");
  await page.getByRole("button", { name: "Sophomore" }).click();
  await page.getByRole("button", { name: "Luddy School of Informatics, Computing, and Engineering" }).click();
  await page.getByRole("combobox", { name: "Major" }).fill("inform");
  await shot(page, "1-quiz-major");
  await page.getByRole("option", { name: /^Informatics/ }).click();
  await page.getByRole("combobox", { name: "Minor (optional)" }).fill("busin");
  await page.getByRole("option", { name: /^Business/ }).first().click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Spring 2029" }).click();
  await page.getByRole("button", { name: "1–9" }).click();
  await page.getByRole("button", { name: "English Composition" }).click();
  await shot(page, "1-quiz-gened");
  await page.getByRole("button", { name: "Next" }).click();
  for (const o of ["UX & design", "Data & analytics"]) await page.getByRole("button", { name: o }).click();
  await shot(page, "1-quiz-interests");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "A full-time job" }).click();
  await page.getByRole("button", { name: "14–15 (typical)" }).click();
  await page.getByRole("button", { name: "Internship or job" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Spanish" }).click();
  await page.getByRole("button", { name: "Hands-on projects" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Heavy math" }).click();
  await shot(page, "1-quiz-avoid");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "No", exact: true }).click();
  await page.getByRole("button", { name: "5–10" }).click();
  await page.getByRole("textbox", { name: "What job would you love five years from now?" }).fill("UX researcher at a health-tech company");
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByRole("combobox").fill("intro to informatics");
  await page.getByRole("option", { name: /INFO-I 101/ }).click();
  await expect(page.getByText("1 class added, about 4 credits")).toBeVisible();
  await shot(page, "2-taken");
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByRole("heading", { name: "Maya, build your first roadmap" })).toBeVisible();
  await shot(page, "3-empty");
  await page.getByRole("button", { name: "Try sample notes" }).click();
  await page.getByRole("button", { name: /^Build my roadmap/ }).click();
  await expect(page.getByText(/Built from your counselor's notes/)).toBeVisible();
  await page.getByText("INFO-I 201", { exact: true }).first().click();
  await expect(page.getByRole("complementary", { name: "Class details" })).toContainText("Your counselor named this class.");
  await page.waitForTimeout(300);
  await shot(page, "4-roadmap");
  await page.keyboard.press("Escape");

  // The assistant in the sidebar changes the plan and jumps to the semester it touched.
  await page.getByRole("button", { name: "Make it lighter" }).click();
  await expect(page.getByText(/^Took out /)).toBeVisible();
  await page.getByRole("textbox", { name: "Your question or change" }).fill("add a photography class in fall 2027");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(/^Added .* to Fall 2027\.$/)).toBeVisible();
  await expect(page.getByRole("tab", { name: /Fall 2027/, selected: true })).toBeVisible();

  // ⌘K jumps to Progress.
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox").fill("progress");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "GenEd areas" })).toBeVisible();
  await shot(page, "5-progress");
  // The counselor's suggestions start collapsed, dated, and open on Show.
  const notes = page.getByRole("region", { name: "What your counselor suggested" });
  await expect(notes.getByText(/^Show \d+ suggestions?$/)).toBeVisible();
  await expect(notes.getByRole("listitem").first()).toBeHidden();
  await notes.screenshot({ path: "e2e/.results/5-progress-notes-closed.png" });
  await notes.getByText(/^Show \d+ suggestions?$/).click();
  await expect(notes.getByRole("listitem").first()).toBeVisible();
  await notes.screenshot({ path: "e2e/.results/5-progress-notes-open.png" });

  // Course map: pick a class, follow it, step back through the breadcrumb, pick another.
  await page.getByRole("button", { name: /^Course map/ }).click();
  await page.getByRole("button", { name: /^INFO-I 201 .*not picked$/ }).click();
  await expect(page.getByRole("button", { name: /^INFO-I 201 .*, picked$/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^CSCI-C 200 / })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText("INFO-I 201");
  await page.waitForTimeout(500);
  await shot(page, "7-map-focus");
  await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("button", { name: "Course map" }).click();
  await page.getByRole("button", { name: /^CSCI-C 200 .*not picked$/ }).click();
  await expect(page.getByText(/^2 picked/)).toBeVisible();
  await page.getByRole("button", { name: "Show whole map" }).click();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  await shot(page, "7-map-whole");
  // Dark mode is the student's choice, not the computer's: the app stays white until they switch.
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.waitForTimeout(300);
  await shot(page, "7-map-dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark"); // remembered, applied before first paint
  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await page.emulateMedia({ colorScheme: "light" });

  // Collapse the sidebar to a rail with [.
  await page.getByRole("button", { name: /^Semesters/ }).first().click();
  await page.keyboard.press("[");
  await page.waitForTimeout(350);
  await page.screenshot({ path: "e2e/.results/8-collapsed-1280.png" });
  await page.keyboard.press("[");

  // The roadmap, its chat and its new name survive a reload.
  await page.getByRole("textbox", { name: "Roadmap name" }).fill("UX plan with a lighter fall");
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Roadmap name" })).toHaveValue("UX plan with a lighter fall");
  await expect(page.getByText(/^Added .* to Fall 2027\.$/)).toBeVisible();
  await shot(page, "6-saved");

  // The beginning is one click away: profile, Start over, then the quiz keeps earlier answers.
  await page.getByRole("button", { name: "Your profile" }).click();
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(page.getByRole("heading", { name: "Plan every semester until graduation." })).toBeVisible();
  await page.getByRole("button", { name: /^Start/ }).click();
  await expect(page.getByRole("group", { name: "What year are you?" }).getByRole("button", { name: "Sophomore" })).toHaveAttribute("aria-pressed", "true");
  for (let i = 0; i < 16; i++) await page.getByRole("button", { name: /^(Next|Continue)$/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("textbox", { name: "Roadmap name" })).toHaveValue("UX plan with a lighter fall");

  // Edit one answer and come straight back.
  await page.getByRole("button", { name: "Your profile" }).click();
  await page.getByRole("button", { name: "Edit goal" }).click();
  await expect(page.getByRole("heading", { name: "After graduation, what are you aiming for?" })).toBeVisible();
  await page.getByRole("group", { name: "After graduation, what are you aiming for?" }).getByRole("button", { name: "Grad school (master's or PhD)" }).click();
  await page.getByRole("button", { name: "Save and return" }).click();
  await expect(page.getByRole("textbox", { name: "Roadmap name" })).toBeVisible();
  await page.getByRole("button", { name: "Your profile" }).click();
  await expect(page.getByRole("dialog", { name: "Your answers" })).toContainText("Grad school (master's or PhD)");
  await page.keyboard.press("Escape");

  // ?start always opens at the welcome screen with a blank quiz.
  await page.goto("/?start");
  await expect(page.getByRole("heading", { name: "Plan every semester until graduation." })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole("button", { name: /^Start/ }).click();
  await expect(page.getByText("Question 1 of 16")).toBeVisible();
  await expect(page.getByRole("group", { name: "What year are you?" }).getByRole("button", { name: "Sophomore" })).toHaveAttribute("aria-pressed", "false");
  await page.goto("/");
  await expect(page.getByRole("textbox", { name: "Roadmap name" })).toHaveValue("UX plan with a lighter fall");

  // Phones: the sidebar opens as a drawer.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.waitForTimeout(350);
  await page.screenshot({ path: "e2e/.results/9-drawer-375.png" });
});
