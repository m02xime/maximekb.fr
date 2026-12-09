import { expect, test } from "@playwright/test";

test.describe("thèmes", () => {
  for (const theme of ["neural", "lab"] as const) {
    test(`le thème ${theme} s'applique, persiste et reste sans erreur`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
      await page.goto("/fr");
      await expect(page.getByTestId("log").locator(".c-row").first()).toBeVisible(); // hydraté
      await page.getByRole("group", { name: "Thèmes" }).getByRole("button", { name: theme }).click();
      const html = page.locator("html");
      await expect(html).toHaveAttribute("data-theme", theme);
      await expect(page.locator(".neural-backdrop")).toHaveCount(theme === "neural" ? 1 : 0);

      await page.reload();
      await expect(html).toHaveAttribute("data-theme", theme); // appliqué avant l'hydratation
      await page.goto("/fr/lab/snake");
      await expect(html).toHaveAttribute("data-theme", theme);
      await expect(page.getByTestId("demo-stage").locator("canvas").first()).toBeVisible();

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      expect(errors).toEqual([]);
    });
  }

  test("Neural : le réseau du fond apprend et se laisse contredire d'un clic sur le fond", async ({ page }) => {
    await page.goto("/fr");
    await expect(page.getByTestId("log").locator(".c-row").first()).toBeVisible();
    await page.getByRole("group", { name: "Thèmes" }).getByRole("button", { name: "neural" }).click();
    const box = page.locator(".neural-backdrop");
    await expect(box).toHaveAttribute("data-steps", /\d+/);
    const steps = Number(await box.getAttribute("data-steps"));
    await expect.poll(async () => Number(await box.getAttribute("data-steps"))).toBeGreaterThan(steps); // il s'entraîne
    await expect(box).toContainText("réseau 2·8·8·6·1");

    // un point du fond lui-même (hors fenêtre), s'il en reste à cette largeur d'écran
    const spot = await page.evaluate(() => {
      for (let x = 2; x < window.innerWidth; x += 8)
        for (const y of [window.innerHeight * 0.3, window.innerHeight * 0.6]) {
          const el = document.elementFromPoint(x, y);
          if (el === document.body || el === document.documentElement) return { x, y };
        }
      return null;
    });
    test.skip(!spot, "pas de fond visible à cette largeur");
    const before = Number(await box.getAttribute("data-samples"));
    await page.mouse.click(spot!.x, spot!.y);
    await expect(box).toHaveAttribute("data-samples", String(before + 1));
  });

  test("retour au thème Console", async ({ page }) => {
    await page.goto("/fr");
    await expect(page.getByTestId("log").locator(".c-row").first()).toBeVisible();
    const group = page.getByRole("group", { name: "Thèmes" });
    await group.getByRole("button", { name: "lab" }).click();
    await group.getByRole("button", { name: "console" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "console");
    await expect(group.getByRole("button", { name: "console" })).toHaveAttribute("aria-pressed", "true");
  });
});
