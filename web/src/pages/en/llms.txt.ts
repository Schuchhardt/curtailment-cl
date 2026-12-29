import { llms } from "../../server";

export const GET = async () => new Response(await llms("en"), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
