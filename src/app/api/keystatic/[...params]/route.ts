import { makeRouteHandler } from "@keystatic/next/route-handler";
import config, { keystaticStorage } from "../../../../../keystatic.config";

const handler = makeRouteHandler({ config });
const off = () => new Response("Not found", { status: 404 });
// Local mode writes to disk, so it is refused outside `npm run dev`.
const live = !(keystaticStorage === "local" && process.env.NODE_ENV === "production");

export const GET = live ? handler.GET : off;
export const POST = live ? handler.POST : off;
