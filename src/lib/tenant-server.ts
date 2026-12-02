import { headers } from "next/headers";
import { cache } from "react";
import { requestHost } from "./host";
import type { Tenant } from "./tenant";
import { resolveTenant } from "./tenant-resolve";

/** The school of the domain this request came to, resolved once per request on the server. */
export const getTenant = cache(async (): Promise<Tenant> => resolveTenant(requestHost(await headers())));
