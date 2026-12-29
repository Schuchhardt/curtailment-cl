import { path } from "../links";
import { pages, renderMarkdown, type Page } from "../server";

export async function getStaticPaths() {
  return (await pages()).map((page) => ({ params: { path: path(page.key, page.arg, page.lang) || "index" }, props: page }));
}
export const GET = async ({ props }: { props: Page }) => new Response(await renderMarkdown(props), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
