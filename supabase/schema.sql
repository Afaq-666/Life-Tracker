-- Daily Tracker schema. Run in Supabase dashboard > SQL Editor. Safe to re-run.

-- daily log, one row per day
create table if not exists daily_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  log_date date not null,
  wake_time time,
  meal_1_time time,
  meal_2_time time,
  meal_3_time time,
  snack_time time,
  deep_block_done boolean,
  deep_block_note text check (char_length(deep_block_note) <= 200),
  energy_3pm smallint check (energy_3pm between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, log_date)
);

-- weekly log, week_start is always a Monday
create table if not exists weekly_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  weight_kg numeric(5,2) check (weight_kg > 0),
  job_applications integer check (job_applications >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, week_start)
);

-- single settings row
create table if not exists settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  program_start_date date not null,
  timezone text not null default 'Asia/Karachi'
);

-- keep updated_at current
create or replace function set_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists daily_updated on daily_logs;
create trigger daily_updated before update on daily_logs
  for each row execute function set_updated_at();
drop trigger if exists weekly_updated on weekly_logs;
create trigger weekly_updated before update on weekly_logs
  for each row execute function set_updated_at();

-- row level security: user sees only own rows
alter table daily_logs enable row level security;
alter table weekly_logs enable row level security;
alter table settings enable row level security;

drop policy if exists own_daily on daily_logs;
create policy own_daily on daily_logs for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists own_weekly on weekly_logs;
create policy own_weekly on weekly_logs for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists own_settings on settings;
create policy own_settings on settings for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- make the API see the new tables right away
notify pgrst, 'reload schema';
