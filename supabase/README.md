# Supabase setup

1. Create a project at supabase.com and copy the URL, anon key and service-role key into `.env.local`.
2. Run `migrations/0001_init.sql`, then `migrations/0002_payee_match.sql`, in the SQL editor (or `supabase db push` if the CLI is linked).
3. Create users under Authentication > Users (or enable sign-up). No manual profile or admin row is needed:
   on first login the app calls `/api/onboarding`, which runs `create_business()` and makes that user the admin of a new business.
4. Confirm Storage has private buckets `screenshots` and `reports`.
