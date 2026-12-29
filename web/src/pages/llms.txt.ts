import { llms } from "../server";

export const GET = async () => new Response(await llms("es"), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
