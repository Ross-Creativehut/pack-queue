# Pack queue

Warehouse pack queue for Creative Hut: managers release orders, staff claim, print a 4x6 packing list plus one address label per parcel on the label printer, scan the An Post label and mark packed. Plan: https://claude.ai/artifact/NUpuL1jVZa9LxSFm1tG3pj

- `public/config.js`: public Supabase URL and publishable key.
- `public/labels.html`: the current address label printer (unchanged).
- `supabase/migrations/`: database tables, claim rules and row level security.
- `supabase/seed_staff.sql`: staff list and who can release orders.
- `netlify/functions/keep-alive.mjs`: pings Supabase every 3 days so the free project never pauses.

Supabase project: `pack-queue` (ref `xnlbdmydtkglmkmobmzn`) in the free organisation CH Warehouse Ops, eu-west-1. Both migrations and the staff list are applied. A pg_cron job returns claims left for 2 hours to the queue every 15 minutes.

Netlify environment variables (set in the Netlify dashboard, never committed): `CHAT_WEBHOOK_URL` (optional), and later `UNLEASHED_API_ID`, `UNLEASHED_API_KEY`.

## Hosting on Vercel

The repo is linked to the Vercel project `pack-queue`; every push to `main` deploys. `vercel.json` serves `public/` and runs `api/keep-alive.js` once a day at 06:00 UTC so the free Supabase project never pauses. The Netlify files are kept in case hosting moves there later.
