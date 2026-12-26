-- Freezing a plan, personal training, enquiries, and receipts with GST bills. Only adds things, so the version before this one still runs.

-- Personal training is sold like a plan, from its own list, and never changes how long a member can use the gym.
alter table plans add column kind text not null default 'gym' check (kind in ('gym', 'training'));
alter table memberships add column trainer text;
alter table memberships drop constraint memberships_kind_check;
alter table memberships add constraint memberships_kind_check check (kind in ('joining', 'renewal', 'import', 'training'));
alter table memberships add constraint memberships_trainer check ((kind = 'training') = (trainer is not null));

-- A freeze runs from from_day up to, but not including, to_day: the day they are back.
create table freezes (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references gyms(id) on delete cascade,
  member_id uuid not null,
  from_day date not null,
  to_day date not null,
  reason text not null,
  saved_by text default nullif(current_setting('app.saved_by', true), ''),
  created_at timestamptz not null default now(),
  unique (gym_id, id),
  foreign key (gym_id, member_id) references members (gym_id, id) on delete cascade,
  check (to_day >= from_day)
);
create index freezes_member on freezes (member_id, from_day desc);
-- The days a freeze adds to what a member bought. Coming back early adds a second row that takes the unused days off again.
create table freeze_days (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references gyms(id) on delete cascade,
  freeze_id uuid not null,
  membership_id uuid not null,
  days int not null check (days <> 0),
  created_at timestamptz not null default now(),
  foreign key (gym_id, freeze_id) references freezes (gym_id, id) on delete cascade,
  foreign key (gym_id, membership_id) references memberships (gym_id, id) on delete cascade
);
create index freeze_days_membership on freeze_days (membership_id);

create table enquiries (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references gyms(id) on delete cascade,
  name text not null,
  phone text not null,
  source text not null,
  note text not null default '',
  status text not null default 'open' check (status in ('open', 'joined', 'lost')),
  follow_on date,
  lost_reason text not null default '',
  member_id uuid,
  came_on date not null,
  closed_on date,
  saved_by text default nullif(current_setting('app.saved_by', true), ''),
  created_at timestamptz not null default now(),
  foreign key (gym_id, member_id) references members (gym_id, id) on delete cascade,
  check ((status = 'open') = (follow_on is not null))
);
create unique index enquiries_one_open on enquiries (gym_id, phone) where status = 'open';
create index enquiries_gym_day on enquiries (gym_id, came_on desc);

-- A receipt or tax bill keeps its own copy of every word on it, so it never changes after it was given. cgst and sgst are in paise.
create table bills (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references gyms(id) on delete cascade,
  member_id uuid not null,
  code text not null unique,
  key uuid,
  kind text not null check (kind in ('receipt', 'invoice')),
  series text not null,
  no int not null,
  day date not null,
  member_name text not null,
  gym jsonb not null,
  lines jsonb not null,
  off int not null default 0 check (off >= 0),
  total int not null check (total > 0),
  paid int not null check (paid >= 0),
  mode text,
  balance int not null default 0 check (balance >= 0),
  cgst int not null default 0,
  sgst int not null default 0,
  saved_by text default nullif(current_setting('app.saved_by', true), ''),
  created_at timestamptz not null default now(),
  unique (gym_id, id),
  unique (gym_id, series, no),
  foreign key (gym_id, member_id) references members (gym_id, id) on delete cascade
);
create index bills_member on bills (member_id, created_at desc);
create index bills_gym_day on bills (gym_id, day);
create index bills_key on bills (gym_id, key);
alter table payments add column bill_id uuid;
alter table payments add constraint payments_bill foreign key (gym_id, bill_id) references bills (gym_id, id);
alter table memberships add column bill_id uuid;
alter table memberships add constraint memberships_bill foreign key (gym_id, bill_id) references bills (gym_id, id);

do $$ declare t text; begin
  foreach t in array array['freezes','freeze_days','enquiries','bills'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy own_gym on %I using (gym_id = nullif(current_setting(''app.gym_id'', true), '''')::uuid) with check (gym_id = nullif(current_setting(''app.gym_id'', true), '''')::uuid)', t);
    execute format('grant select, insert, update, delete on %I to gym_app', t);
  end loop;
end $$;
revoke update, delete on bills, freeze_days from gym_app;
