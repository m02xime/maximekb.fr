import { NextResponse, type NextRequest } from "next/server";
import { DEMO_IDS } from "@/demos/catalog";
import { hasLocale, negotiateLocale } from "@/lib/i18n";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const [, first = "", section, demo, ...rest] = pathname.split("/");

  if (!hasLocale(first)) {
    const locale = negotiateLocale(request.headers.get("accept-language"));
    request.nextUrl.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
    return NextResponse.redirect(request.nextUrl);
  }

  // Démo inconnue : on montre la liste du Lab avec un vrai statut 404, avant tout rendu
  // (sinon le squelette statique part en 200 avant que notFound() ne s'applique).
  if (section === "lab" && demo && (!DEMO_IDS.has(demo) || rest.length > 0)) {
    // NextResponse.rewrite ignore `status` : on sert la page Lab (statique) avec le statut 404.
    const url = request.nextUrl.clone();
    url.pathname = `/${first}/lab`;
    url.search = "";
    const page = await fetch(url, { headers: { accept: "text/html" } });
    return new NextResponse(page.body, {
      status: 404,
      headers: { "content-type": page.headers.get("content-type") ?? "text/html; charset=utf-8", "cache-control": "no-store" },
    });
  }
}

export const config = {
  matcher: ["/((?!_next|api|favicon.ico|.*\\..*).*)"],
};
