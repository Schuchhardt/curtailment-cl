import { llmsFull } from "../../server";

export const GET = async () => new Response(await llmsFull("en"), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
