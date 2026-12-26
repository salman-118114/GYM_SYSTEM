-- One database for all gyms. Every gym-owned row carries gym_id.
-- The app works inside a gym as the role gym_app, which can only see rows of the gym set in app.gym_id.

create table gyms (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  area text not null,
  city text not null,
  phone text not null,
  opens text not null default '05:30',
  closes text not null default '22:00',
  style text not null default 'iron',
  color text not null default '#f5b301',
  logo_id uuid,
  plan text not null default 'trial' check (plan in ('trial', 'basic', 'premium')),
  trial_ends_at timestamptz not null,
  paid_until date,
  paused boolean not null default false,
  pin_hash text,
  gate_token text not null unique,
  settings jsonb not null default '{}',
  site jsonb not null default '{}',
  site_status text not null default 'none' check (site_status in ('none', 'requested', 'live')),
  last_active_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table owners (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references gyms(id) on delete cascade,
  name text not null,
  email text not null unique,
  phone text not null unique,
  password_hash text not null,
  created_at timestamptz not null default now()
);

-- Only a hash of each token is stored, so a copy of the database can't be used to sign in.
create table sessions (
  token_hash text primary key,
  kind text not null check (kind in ('owner', 'admin', 'reset')),
  owner_id uuid references owners(id) on delete cascade,
  gym_id uuid references gyms(id) on delete cascade,
  desk boolean not null default false,
  expires_at timestamptz not null
);

create table attempts (key text not null, at timestamptz not null default now());
create index attempts_key on attempts (key, at);

create table images (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references gyms(id) on delete cascade,
  kind text not null check (kind in ('logo', 'photo')),
  type text not null,
  data bytea not null,
  created_at timestamptz not null default now()
);

create table plans (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references gyms(id) on delete cascade,
  name text not null,
  days int not null check (days between 1 and 1500),
  price int not null check (price between 0 and 1000000),
  position int not null default 0,
  active boolean not null default true,
  unique (gym_id, id)
);

create table members (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references gyms(id) on delete cascade,
  name text not null,
  phone text not null default '',
  code text not null unique,
  joined_on date not null,
  imported boolean not null default false,
  created_at timestamptz not null default now(),
  unique (gym_id, id)
);
create index members_gym on members (gym_id);

-- One row each time a member joins or renews. What they owe is price minus payments; it is never stored.
create table memberships (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references gyms(id) on delete cascade,
  member_id uuid not null,
  plan_id uuid not null,
  plan_name text not null,
  kind text not null check (kind in ('joining', 'renewal', 'import')),
  sold_on date not null,
  ends date not null,
  full_price int not null check (full_price >= 0),
  price int not null check (price >= 0 and price <= full_price),
  discount_reason text,
  created_at timestamptz not null default now(),
  unique (gym_id, id),
  foreign key (gym_id, member_id) references members (gym_id, id) on delete cascade,
  foreign key (gym_id, plan_id) references plans (gym_id, id),
  check (price = full_price or discount_reason is not null)
);
create index memberships_member on memberships (member_id, ends desc);
create index memberships_gym_day on memberships (gym_id, sold_on);

create table payments (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references gyms(id) on delete cascade,
  member_id uuid not null,
  membership_id uuid not null,
  amount int not null check (amount > 0),
  mode text not null check (mode in ('UPI', 'Cash', 'Card')),
  paid_on date not null,
  created_at timestamptz not null default now(),
  foreign key (gym_id, member_id) references members (gym_id, id) on delete cascade,
  foreign key (gym_id, membership_id) references memberships (gym_id, id) on delete cascade
);
create index payments_gym_day on payments (gym_id, paid_on);
create index payments_membership on payments (membership_id);

create table checkins (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references gyms(id) on delete cascade,
  member_id uuid not null,
  at timestamptz not null default now(),
  result text not null check (result in ('good', 'warn', 'expired', 'repeat')),
  foreign key (gym_id, member_id) references members (gym_id, id) on delete cascade
);
create index checkins_gym_at on checkins (gym_id, at desc);
create index checkins_member_at on checkins (member_id, at desc);

create table expenses (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references gyms(id) on delete cascade,
  spent_on date not null,
  type text not null,
  note text not null default '',
  amount int not null check (amount > 0),
  mode text not null check (mode in ('Cash', 'UPI', 'Card', 'Bank')),
  created_at timestamptz not null default now()
);
create index expenses_gym_day on expenses (gym_id, spent_on);

create table closings (
  gym_id uuid not null references gyms(id) on delete cascade,
  day date not null,
  opening int not null,
  cash_in int not null,
  cash_out int not null,
  counted int not null check (counted >= 0),
  leave int not null check (leave >= 0 and leave <= counted),
  reason text not null default '',
  primary key (gym_id, day)
);

create table reminders (
  gym_id uuid not null references gyms(id) on delete cascade,
  member_id uuid not null,
  list text not null,
  sent_on date not null,
  primary key (member_id, list),
  foreign key (gym_id, member_id) references members (gym_id, id) on delete cascade
);

-- One key per form that was opened. Saving the same form twice does nothing the second time.
create table form_keys (
  gym_id uuid not null references gyms(id) on delete cascade,
  key uuid not null,
  at timestamptz not null default now(),
  primary key (gym_id, key)
);

-- Demo bookings, website requests and password help, for the admin panel.
create table requests (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid references gyms(id) on delete cascade,
  kind text not null check (kind in ('demo', 'website', 'password')),
  name text not null default '',
  phone text not null default '',
  gym_name text not null default '',
  note text not null default '',
  done boolean not null default false,
  created_at timestamptz not null default now()
);

do $$ begin
  if not exists (select from pg_roles where rolname = 'gym_app') then create role gym_app nologin; end if;
  execute format('grant gym_app to %I', current_user);
end $$;
grant usage on schema public to gym_app;

do $$ declare t text; begin
  foreach t in array array['images','plans','members','memberships','payments','checkins','expenses','closings','reminders','form_keys'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy own_gym on %I using (gym_id = nullif(current_setting(''app.gym_id'', true), '''')::uuid) with check (gym_id = nullif(current_setting(''app.gym_id'', true), '''')::uuid)', t);
    execute format('grant select, insert, update, delete on %I to gym_app', t);
  end loop;
end $$;
-- Payments and past memberships are a record: the app can add to them, never change or remove them.
revoke update, delete on payments, memberships from gym_app;
