-- Racklane Club: people who train, at any gym. These tables are outside every gym, so a gym's own role (gym_app) can't read them.
create table club_people (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null unique,
  password_hash text not null,
  code text not null unique,
  -- Their pass at a gym that uses the app. It counts only while the pass still has this code, so a replaced pass stops working here too.
  member_id uuid unique references members(id) on delete set null,
  member_code text,
  created_at timestamptz not null default now()
);
create table club_plans (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references club_people(id) on delete cascade,
  fee int not null check (fee > 0),
  starts date not null,
  ends date not null check (ends >= starts),
  rest smallint[] not null default '{}',
  -- Visits are counted day by day from here. Before it we only have the number the person gave.
  counted_from date not null check (counted_from >= starts),
  before int not null default 0 check (before >= 0),
  created_at timestamptz not null default now()
);
create index club_plans_person on club_plans (person_id, created_at desc);
create table club_visits (person_id uuid not null references club_people(id) on delete cascade, day date not null, at timestamptz not null default now(), primary key (person_id, day));
create table club_sessions (token_hash text primary key, person_id uuid not null references club_people(id) on delete cascade, kind text not null check (kind in ('in', 'reset')), expires_at timestamptz not null);
