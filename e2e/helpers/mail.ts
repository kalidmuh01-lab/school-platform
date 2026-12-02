/** Reads the local test mailbox (Mailpit in the local Supabase stack). Test-only. */
const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

export async function waitForLink(to: string, timeoutMs = 20_000): Promise<string> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const search = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
    if (search.ok) {
      const { messages } = (await search.json()) as { messages?: Array<{ ID: string }> };
      const id = messages?.[0]?.ID;
      if (id) {
        const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${id}`)).json()) as { HTML: string };
        const href = /href="([^"]+)"/.exec(msg.HTML)?.[1];
        if (href) return href.replaceAll("&amp;", "&");
      }
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`no email to ${to}`);
}
