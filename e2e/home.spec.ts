import { expect, test } from "@playwright/test";

test.describe("accueil Console", () => {
  test("la racine redirige vers la langue du navigateur", async ({ browser }) => {
    const ctx = await browser.newContext({ locale: "en-US", extraHTTPHeaders: { "accept-language": "en-US,en;q=0.9" } });
    const page = await ctx.newPage();
    await page.goto("/");
    await expect(page).toHaveURL(/\/en$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await ctx.close();
  });

  test("affiche le titre, le thème Console et aucune erreur console", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto("/fr");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "console");
    await expect(page.getByText("Nyxara").first()).toBeVisible(); // toujours présent, parmi les projets perso
    await expect(page.getByRole("heading", { name: "ma façon de travailler" })).toBeVisible();
    await expect(page.getByLabel(/Activité par année/)).toContainText("2026");
    await expect(page.getByTestId("log").locator(".c-row").first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("le chat répond à une question d'exemple", async ({ page }) => {
    await page.goto("/fr");
    await page.getByRole("button", { name: /stack principale/ }).click();
    await expect(page.getByTestId("qcount")).toHaveText("1 / 4");
    await expect(page.getByTestId("log")).toContainText("Laravel", { timeout: 10_000 });
  });

  test("le chat affiche la réponse streamée de l'API et envoie l'historique", async ({ page }) => {
    const bodies: unknown[] = [];
    await page.route("**/api/chat", async (route) => {
      bodies.push(route.request().postDataJSON());
      await route.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: "Réponse de test venue de l'API." });
    });
    await page.goto("/fr");
    await page.locator("#q").fill("Première question");
    await page.locator("#q").press("Enter");
    await expect(page.getByTestId("log")).toContainText("Réponse de test venue de l'API.");
    await expect(page.getByTestId("log")).toContainText("ia · claude");
    await page.locator("#q").fill("Deuxième question");
    await page.locator("#q").press("Enter");
    await expect.poll(() => bodies.length).toBe(2);
    expect(bodies[1]).toMatchObject({
      lang: "fr",
      messages: [
        { role: "user", content: "Première question" },
        { role: "assistant", content: "Réponse de test venue de l'API." },
        { role: "user", content: "Deuxième question" },
      ],
    });
  });

  test("le chat signale la limite de débit", async ({ page }) => {
    await page.route("**/api/chat", (route) => route.fulfill({ status: 429, body: '{"error":"rate_limited"}' }));
    await page.goto("/fr");
    await page.locator("#q").fill("Encore une");
    await page.locator("#q").press("Enter");
    await expect(page.getByTestId("log")).toContainText("trop de questions");
  });

  test("le chat accepte une question libre", async ({ page }) => {
    await page.goto("/fr");
    await page.locator("#q").fill("Tu fais de l'IA ?");
    await page.locator("#q").press("Enter");
    await expect(page.getByTestId("log")).toContainText("Tu fais de l'IA ?");
    await expect(page.getByTestId("log")).toContainText("wend", { timeout: 10_000 });
  });

  test("Ctrl+K ouvre la palette et mène à la méthode", async ({ page, isMobile }) => {
    test.skip(isMobile, "raccourci clavier : desktop uniquement");
    await page.goto("/fr");
    // La première ligne du journal est écrite par un effet client : la page est hydratée.
    await expect(page.getByTestId("log").locator(".c-row").first()).toBeVisible();
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await page.keyboard.type("façon");
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(page.locator("#methode")).toHaveClass(/live/);
  });

  test("la bascule de langue passe en anglais", async ({ page }) => {
    await page.goto("/fr");
    await page.getByTestId("lang-switch").click();
    await expect(page).toHaveURL(/\/en$/);
    await expect(page.getByText("Welcome to Maxime's portfolio")).toBeVisible();
  });

  test("pas de défilement horizontal", async ({ page }) => {
    await page.goto("/fr");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
