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

-- added later: what was eaten, and how long the deep block lasted
alter table daily_logs add column if not exists meal_1_note text check (char_length(meal_1_note) <= 200);
alter table daily_logs add column if not exists meal_2_note text check (char_length(meal_2_note) <= 200);
alter table daily_logs add column if not exists meal_3_note text check (char_length(meal_3_note) <= 200);
alter table daily_logs add column if not exists snack_note text check (char_length(snack_note) <= 200);
alter table daily_logs add column if not exists deep_block_minutes smallint
  check (deep_block_minutes between 1 and 1440);

-- added later: morning run (distance always stored in km)
alter table daily_logs add column if not exists run_km numeric(5,2)
  check (run_km > 0 and run_km < 1000);
alter table daily_logs add column if not exists run_minutes smallint
  check (run_minutes between 1 and 1440);

-- added later: energy calibration check-ins (energy_3pm is the existing 3pm one)
alter table daily_logs add column if not exists energy_1030 smallint check (energy_1030 between 1 and 5);
alter table daily_logs add column if not exists energy_2100 smallint check (energy_2100 between 1 and 5);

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

-- display preferences; the database always stores kg and 24h times
alter table settings add column if not exists weight_unit text not null default 'kg'
  check (weight_unit in ('kg', 'lb'));
alter table settings add column if not exists time_format text not null default '24h'
  check (time_format in ('24h', '12h'));
alter table settings add column if not exists distance_unit text not null default 'km'
  check (distance_unit in ('km', 'mi'));

-- energy calibration: 14 days from this date (null = no calibration)
alter table settings add column if not exists calibration_start date;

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
