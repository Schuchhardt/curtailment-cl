import { url } from "../links";
import { pages, SITE } from "../server";

export async function GET() {
  const at = (key: Parameters<typeof url>[0], arg: string | undefined, lang: "es" | "en") => SITE + url(key, arg, lang);
  const rows = (await pages()).map(({ key, arg, lang }) => `<url><loc>${at(key, arg, lang)}</loc>${(["es", "en"] as const).map((l) =>
    `<xhtml:link rel="alternate" hreflang="${l}" href="${at(key, arg, l)}"/>`).join("")}</url>`);
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${rows.join("\n")}\n</urlset>\n`,
    { headers: { "Content-Type": "application/xml" } });
}
