import { spread } from "../data";

/** For the browser, which builds the home page again and must say the same as the server. */
export const GET = async () => new Response(JSON.stringify(await spread()), { headers: { "Content-Type": "application/json" } });
