# Daily Tracker

Personal habit tracker. React + Vite + TypeScript + Tailwind, with Supabase (Postgres, Auth, RLS) as the only backend.

## Supabase setup (once)

1. Create a project at supabase.com (free plan).
2. Dashboard > **SQL Editor** > paste and run `supabase/schema.sql`.
3. Dashboard > **Authentication > Users > Add user > Create new user**: enter your email and password and tick **Auto Confirm User**.
4. Dashboard > **Authentication > Sign In / Providers**: turn off **Allow new users to sign up**.
5. Dashboard > **Project Settings > API**: copy the Project URL and the `anon` public key.
6. Copy `.env.example` to `.env` and paste both values in. Never use the `service_role` key.
7. Later, when deployed: **Authentication > URL Configuration** > set Site URL to the Cloudflare Pages URL.

## Run locally

```
npm install
npm run dev
```

On first login you'll be asked for the program start date. That creates your single settings row.

## Notes

- All date logic uses Asia/Karachi. Weeks run Monday to Sunday; Week 1 is the week containing the program start date.
- Targets live in `src/targets.ts`.
- Supabase free projects pause after about a week without activity. Resume from the dashboard; data is kept.
