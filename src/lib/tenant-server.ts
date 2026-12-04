import { cookies, headers } from "next/headers";
import { cache } from "react";
import { requestHost } from "./host";
import { LANG_COOKIE, withLocaleChoice, type Tenant } from "./tenant";
import { resolveTenant } from "./tenant-resolve";

/**
 * The school of the domain this request came to, resolved once per request on the server.
 * The language follows the person's EN/SO choice (cookie) when they made one.
 */
export const getTenant = cache(async (): Promise<Tenant> => {
  const [h, c] = await Promise.all([headers(), cookies()]);
  return withLocaleChoice(await resolveTenant(requestHost(h)), c.get(LANG_COOKIE)?.value);
});
