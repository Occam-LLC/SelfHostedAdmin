import { createMiddleware } from "hono/factory";

/**
 * Refuses changes that another website asks the user's browser to make.
 * Anyone who can open the dashboard may use it; other pages open in the same browser may not.
 */
export const rejectForeignSites = createMiddleware(async (c, next) => {
  const site = c.req.header("Sec-Fetch-Site");
  const isRead = c.req.method === "GET" || c.req.method === "HEAD";
  if (!isRead && site && site !== "same-origin" && site !== "none") {
    return c.json({ error: { code: "FORBIDDEN", detail: "Cross-site request" } }, 403);
  }
  await next();
});
