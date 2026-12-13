# ShareShelfAi

Peer-to-peer rental marketplace with AI condition checks (university project). Next.js 14, Supabase, Gemini.

## Setup
1. In Supabase, open the SQL Editor. New project: run `supabase/setup-all.sql` once (it contains everything below). Or run, in order: `supabase/schema.sql`, `stage2.sql`, `stage3.sql` (replace `YOUR_EMAIL_HERE` with your email first, after creating your account on the site), `stage4.sql`, `stage5.sql`.
2. In Vercel (or `.env.local`), set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `GEMINI_API_KEY`. Optional: `GEMINI_MODEL`.
3. `npm install`, then `npm run dev`.

## Known limits
- Payment is simulated: confirming a booking only changes its status.
- The AI condition verdict is sent from the browser when a listing is saved. The database now locks prices, review status and the verdict after creation, but a full launch should save listings through a server route using a service-role key.
