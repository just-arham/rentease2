# RentEase (university project)

Peer-to-peer rental marketplace. Stage 1: accounts, browse and search, item pages, bookings with the 20% booking fee (simulated payment).

## Deploy using only your browser
1. Supabase: open your project > SQL Editor > New query. Paste all of `supabase/schema.sql` and press Run.
2. Supabase: Project Settings > API. Copy the Project URL and the anon public key.
3. Supabase: Authentication > Providers > Email. For easy testing, turn off "Confirm email".
4. GitHub: create a new repository, then Add file > Upload files. Drag in everything inside this folder (not the folder itself). Commit.
5. Vercel: Add New > Project > import the repository. Under Environment Variables add:
   - NEXT_PUBLIC_SUPABASE_URL = the Project URL
   - NEXT_PUBLIC_SUPABASE_ANON_KEY = the anon public key
   Press Deploy.
   Testing Commit
