import { expect, test } from "@playwright/test";

test.describe("contact, CV et favicon", () => {
  test("le bloc contact pointe vers LinkedIn, GitHub, le CV et le chat", async ({ page }) => {
    await page.goto("/fr");
    const nav = page.getByRole("navigation", { name: "contact" });
    await expect(nav.getByRole("link", { name: /linkedin/ })).toHaveAttribute("href", "https://www.linkedin.com/in/maxime-kock-bouabid/");
    await expect(nav.getByRole("link", { name: /github/ })).toHaveAttribute("href", "https://github.com/m02xime");
    await expect(nav.getByRole("link", { name: /linkedin/ })).toHaveAttribute("rel", /noopener/);
    await expect(page.getByTestId("log").locator(".c-row").first()).toBeVisible(); // hydraté
    await nav.getByRole("button", { name: /chat/ }).click();
    await expect(page.locator("#q")).toBeFocused();
    await nav.getByRole("link", { name: /^≡?\s*cv$/i }).click();
    await expect(page).toHaveURL(/\/fr\/cv$/);
  });

  for (const [lang, h] of [["fr", "expérience"], ["en", "experience"]] as const) {
    test(`page CV (${lang})`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(`/${lang}/cv`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Maxime Kock-Bouabid");
      await expect(page.getByRole("heading", { level: 2, name: new RegExp(h) })).toBeVisible();
      await expect(page.getByText("SI2P").first()).toBeVisible();
      await expect(page.getByText("@")).toHaveCount(0); // aucune adresse e-mail publiée
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      expect(errors).toEqual([]);
    });
  }

  test("favicon pixel et icône Apple servis", async ({ page, request }) => {
    await page.goto("/fr");
    const icon = page.locator('link[rel="icon"][href*="icon.svg"]');
    await expect(icon).toHaveCount(1);
    const res = await request.get((await icon.getAttribute("href"))!);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("svg");
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  });
});
