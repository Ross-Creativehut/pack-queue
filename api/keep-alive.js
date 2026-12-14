// Daily ping so the free Supabase project never sits idle for a week and pauses.
// Uses the public (publishable) key only: it reads one row the anon role can't see, which still counts as activity.
const URL_ = "https://xnlbdmydtkglmkmobmzn.supabase.co";
const KEY = "sb_publishable_eJiYmh1-kEoqP-HiOKQ1zA_Krh14AUq";

export default async function handler(req, res) {
  try {
    const r = await fetch(`${URL_}/rest/v1/staff?select=email&limit=1`, { headers: { apikey: KEY } });
    res.status(r.ok ? 200 : 502).json({ ok: r.ok, status: r.status, at: new Date().toISOString() });
  } catch (e) {
    res.status(502).json({ ok: false, error: String(e) });
  }
}
