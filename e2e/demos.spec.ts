import { expect, test } from "@playwright/test";

const IDS = ["snake", "partikul", "donut", "universe", "chess", "imagepart"];

test.describe("lab", () => {
  test("la page Lab liste les démos et y mène", async ({ page }) => {
    await page.goto("/fr/lab");
    for (const id of IDS) await expect(page.locator(`a[href="/fr/lab/${id}"]`)).toBeVisible();
    await page.locator('a[href="/fr/lab/donut"]').click();
    await expect(page).toHaveURL(/\/fr\/lab\/donut$/);
  });

  for (const id of IDS) {
    test(`la démo ${id} se charge sans erreur ni débordement`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
      await page.goto(`/fr/lab/${id}`);
      const stage = page.getByTestId("demo-stage");
      await expect(stage).toBeVisible();
      // La démo a remplacé l'écran de chargement par son propre contenu.
      await expect(stage.locator("canvas, [data-demo-ready]").first()).toBeVisible({ timeout: 15_000 });
      await page.waitForTimeout(1500); // laisse tourner quelques images de la simulation
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      expect(errors).toEqual([]);
    });
  }

  test("revenir sur une démo ne fige pas la page (boucle mise en page ↔ redimensionnement)", async ({ page }) => {
    for (const id of ["imagepart", "snake", "imagepart", "partikul", "imagepart"]) {
      await page.goto(`/fr/lab/${id}`);
      await expect(page.getByTestId("demo-stage").locator("canvas").first()).toBeVisible({ timeout: 15_000 });
      // Une page figée ne répond jamais : un seuil large (5 s) distingue « figé » de « lent sous charge ».
      const t0 = Date.now();
      await page.evaluate(() => document.title);
      expect(Date.now() - t0).toBeLessThan(5_000);
    }
  });

  test("échecs : le clavier annonce la case et la pièce sélectionnée", async ({ page, isMobile }) => {
    test.skip(isMobile, "navigation clavier : desktop");
    await page.goto("/fr/lab/chess");
    const board = page.getByRole("application", { name: /Échiquier/ });
    await board.focus();
    const live = page.locator(".sr-only[aria-live]");
    await expect(live).toContainText("Curseur e2 : pion blanc");
    await page.keyboard.press("Enter");
    await expect(live).toContainText("Pièce e2 sélectionnée, 2 coups possibles");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status").first()).toContainText(/e2.?e4|e4/, { timeout: 10_000 });
  });

  test("une démo inconnue renvoie une 404", async ({ page }) => {
    const res = await page.goto("/fr/lab/inexistante");
    expect(res?.status()).toBe(404);
  });
});
