import { expect, test } from "@playwright/test";

/** Aperçu de lien (LinkedIn, X, Slack…) : og:image 1200×630 et carte Twitter large, en FR et en EN. */
for (const path of ["/fr", "/en", "/fr/cv", "/en/cv"]) {
  test(`${path} expose une image de partage 1200×630`, async ({ page, request }) => {
    await page.goto(path);
    const og = page.locator('meta[property="og:image"]').first();
    await expect(og).toHaveAttribute("content", /^https:\/\/www\.maximekb\.fr\/(fr|en)(\/cv)?\/opengraph-image/);
    await expect(page.locator('meta[property="og:image:width"]').first()).toHaveAttribute("content", "1200");
    await expect(page.locator('meta[property="og:image:height"]').first()).toHaveAttribute("content", "630");
    await expect(page.locator('meta[property="og:image:alt"]').first()).toHaveAttribute("content", /maximekb\.fr/);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
    await expect(page.locator('meta[name="twitter:image"]').first()).toHaveAttribute("content", /twitter-image/);

    // L'image elle-même : un PNG de 1200×630 servi par ce serveur.
    const local = new URL((await og.getAttribute("content"))!).pathname;
    const res = await request.get(local);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("image/png");
    const png = await res.body();
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(630);
  });
}

test("la fiche Partikul pointe vers son dépôt GitHub public et se partage avec son propre titre", async ({ page }) => {
  await page.goto("/fr/lab/partikul");
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", /^Particules audio · Lab/);
  await expect(page.locator('meta[property="og:image"]').first()).toHaveAttribute("content", "https://www.maximekb.fr/fr/opengraph-image/card");
  await expect(page.getByRole("link", { name: /github\.com\/m02xime\/Partikul/ })).toHaveAttribute("href", "https://github.com/m02xime/Partikul");
});
