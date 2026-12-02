import { headers } from "next/headers";
import { cache } from "react";
import { normalizeHost } from "./host";
import type { Tenant } from "./tenant";
import { resolveTenant } from "./tenant-resolve";

/**
 * The school of the domain this request came to. Resolved on the server from the Host header
 * (once per request), never from a header or field the client could add.
 */
export const getTenant = cache(async (): Promise<Tenant> => resolveTenant(normalizeHost((await headers()).get("host"))));
