import { headers } from "next/headers";
import { decodeTenant, TENANT_HEADER, type Tenant } from "./tenant";

export async function getTenant(): Promise<Tenant> {
  return decodeTenant((await headers()).get(TENANT_HEADER));
}
