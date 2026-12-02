import { test, expect, type Page } from "@playwright/test";
const profile = { name: "Maya Chen-Rodriguez", year: "Sophomore", school: "Luddy School of Informatics, Computing, and Engineering", major: "Informatics", minor: "Business", gradTerm: "Spring 2029", summer: [], interests: ["UX & design", "Data & analytics"], goal: "A full-time job", credits: "14–15 (typical)", learn: [], priorCredits: "None", genedDone: [], language: "Spanish", avoid: [], honors: "No", time: "5–10", taken: ["INFO-I 101"], takenOther: [] };
const errors: string[] = [];
async function shots(page: Page, name: string) {
  for (const theme of ["light", "dark"]) {
    await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
    for (const w of [1280, 375]) {
      await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(350);
      await page.screenshot({ path: `e2e/.results/sweep/${name}-${w}-${theme}.png`, fullPage: true });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (over > 0) errors.push(`${name} ${w} ${theme}: page scrolls sideways by ${over}px`);
    }
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => { document.documentElement.dataset.theme = "light"; });
}
test("sweep", async ({ page }) => {
  test.setTimeout(240_000);
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errors.push(`console ${m.type()}: ${m.text().slice(0, 160)}`); });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  await page.route("**/huggingface.co/**", (r) => r.abort());
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await shots(page, "01-welcome");
  await page.evaluate((p) => localStorage.setItem("crimsonpath_profile_v4", p), JSON.stringify(profile));
  await page.goto("/");
  await shots(page, "02-taken");
  await page.getByRole("button", { name: "Continue" }).click();
  await shots(page, "03-composer");
  await page.getByRole("button", { name: "Try sample notes" }).click();
  await page.getByRole("button", { name: /^Build my roadmap/ }).click();
  await expect(page.getByRole("region", { name: "Clubs" })).toBeVisible();
  await page.waitForTimeout(800);
  await shots(page, "04-semesters");
  await page.locator(".row").first().click();
  await shots(page, "05-details");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^Course map/ }).click();
  await page.waitForTimeout(800);
  await shots(page, "06-map");
  await page.getByRole("button", { name: /^Progress/ }).click();
  for (const s of await page.getByText(/^Show \d+/).all()) await s.click();
  await shots(page, "07-progress");
  const box = page.getByRole("textbox", { name: "Your question or change" });
  for (const q of ["find a club for photography", "what clubs are in my plan?"]) { await box.fill(q); await page.getByRole("button", { name: "Send" }).click(); await page.waitForTimeout(500); }
  await page.getByRole("button", { name: /^Semesters/ }).click();
  await shots(page, "08-chat");
  await page.keyboard.press("Control+k");
  await shots(page, "09-command");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Your profile" }).click();
  await shots(page, "10-profile");
  console.log("ISSUES:\n" + (errors.length ? [...new Set(errors)].join("\n") : "none"));
});
