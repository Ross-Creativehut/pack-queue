// Runs every 3 days so the free Supabase project never pauses for inactivity.
// Uses only the public publishable key: the request counts as activity even though row level security returns no rows.
// Optional env: CHAT_WEBHOOK_URL, to post a warning to the team chat if the ping fails.
export const config = { schedule: "0 6 */3 * *" };

const URL_ = "https://xnlbdmydtkglmkmobmzn.supabase.co";
const KEY = "sb_publishable_eJiYmh1-kEoqP-HiOKQ1zA_Krh14AUq";

export default async () => {
  try {
    const r = await fetch(`${URL_}/rest/v1/staff?select=email&limit=1`, { headers: { apikey: KEY } });
    if (!r.ok) throw new Error(`Supabase answered ${r.status}`);
    return new Response("ok");
  } catch (e) {
    const hook = process.env.CHAT_WEBHOOK_URL;
    if (hook) await fetch(hook, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: `Pack queue keep-alive failed: ${e.message}. The database may pause; check Supabase.` }) }).catch(() => {});
    return new Response("failed", { status: 500 });
  }
};
