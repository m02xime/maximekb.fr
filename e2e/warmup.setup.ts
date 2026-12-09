import { expect, test as setup } from "@playwright/test";

/**
 * Juste après un build, chaque image de partage est rendue au premier accès (~5 s de calcul
 * synchrone qui bloque le serveur Node), puis servie depuis le cache. On les génère ici une fois,
 * avant les autres tests, pour qu'aucun parcours ne se retrouve bloqué derrière ce rendu.
 */
setup("pré-génère les images de partage", async ({ request }) => {
  setup.setTimeout(120_000);
  for (const lang of ["fr", "en"])
    for (const page of ["", "/cv"])
      for (const kind of ["opengraph-image", "twitter-image"]) {
        const res = await request.get(`/${lang}${page}/${kind}/card`, { timeout: 60_000 });
        expect(res.status()).toBe(200);
      }
});
