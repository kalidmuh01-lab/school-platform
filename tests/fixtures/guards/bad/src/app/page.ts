export const leaked = process.env.SUPABASE_SERVICE_ROLE_KEY;
export const publicSecret = process.env.NEXT_PUBLIC_SERVICE_ROLE_KEY;
export async function deleteUser(client: { auth: { admin: { deleteUser(id: string): Promise<void> } } }) {
  await client.auth.admin.deleteUser("x");
}
