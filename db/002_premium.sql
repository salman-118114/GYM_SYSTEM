-- Clearing the "Scanned twice" alert, and the Premium features. Everything here only adds, so the version before still works.

-- The owner has spoken to the member. The scan itself stays in the records.
alter table checkins add column cleared_at timestamptz;

-- Who saved it, as a name, so it still reads right after a login is removed. Filled in by the database from app.saved_by.
alter table payments add column saved_by text, add column online_id text;
alter table memberships add column saved_by text;
alter table expenses add column saved_by text;
alter table payments alter column saved_by set default nullif(current_setting('app.saved_by', true), '');
alter table memberships alter column saved_by set default nullif(current_setting('app.saved_by', true), '');
alter table expenses alter column saved_by set default nullif(current_setting('app.saved_by', true), '');
alter table payments drop constraint payments_mode_check, add constraint payments_mode_check check (mode in ('UPI', 'Cash', 'Card', 'Online'));

alter table members add column whatsapp_off boolean not null default false;

-- One login per person. Gym screens never read this table directly, because it holds password hashes.
create table staff (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references gyms(id) on delete cascade,
  name text not null,
  phone text not null,
  password_hash text not null,
  rights text[] not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (gym_id, phone)
);
create index staff_phone on staff (phone);
alter table sessions add column staff_id uuid references staff(id) on delete cascade;
alter table sessions drop constraint sessions_kind_check, add constraint sessions_kind_check check (kind in ('owner', 'admin', 'reset', 'staff'));

alter table gyms add column domain text unique,               -- the gym's own web address
  add column domain_on boolean not null default false,        -- links use it only after it has been checked
  add column wa_number text,                                  -- set while WhatsApp is connected
  add column wa_ready text[] not null default '{}',           -- wordings WhatsApp has approved
  add column wa_problem text,
  add column pay_key text;                                    -- the public half of the gym's Razorpay key

-- Keys for outside services, locked with SECRETS_KEY. Gym screens can't read this table.
create table connections (
  gym_id uuid primary key references gyms(id) on delete cascade,
  wa_phone_id text unique,
  wa_account_id text,
  wa_token text,
  wa_checked_at timestamptz,
  pay_secret text,
  refunds_checked_at timestamptz
);
alter table staff enable row level security;
alter table connections enable row level security;

-- WhatsApp messages. `ref` says what the message is about, so nobody gets the same one twice.
create table messages (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references gyms(id) on delete cascade,
  member_id uuid not null,
  kind text not null check (kind in ('joined', 'receipt', 'due', 'expiring', 'absent')),
  ref text not null,
  phone text not null,
  words jsonb not null,
  status text not null default 'waiting' check (status in ('waiting', 'sending', 'sent', 'delivered', 'read', 'failed', 'skipped')),
  problem text,
  tries int not null default 0,
  wa_id text unique,
  send_after timestamptz not null default now(),
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (gym_id, kind, ref),
  foreign key (gym_id, member_id) references members (gym_id, id) on delete cascade
);
create index messages_waiting on messages (send_after) where status in ('waiting', 'sending');
create index messages_gym on messages (gym_id, created_at desc);

-- One row each time a member starts paying online. It becomes a payment only after Razorpay confirms it.
create table pay_links (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references gyms(id) on delete cascade,
  member_id uuid not null,
  kind text not null check (kind in ('due', 'renew')),
  plan_id uuid,
  plan_name text,
  plan_days int,
  amount int not null check (amount > 0),
  status text not null default 'open' check (status in ('open', 'paid', 'closed')),
  link_id text unique,
  url text,
  payment_id text unique,
  problem text,
  created_at timestamptz not null default now(),
  checked_at timestamptz not null default now(),
  paid_at timestamptz,
  foreign key (gym_id, member_id) references members (gym_id, id) on delete cascade,
  check (kind = 'due' or (plan_id is not null and plan_name is not null and plan_days is not null))
);
create unique index pay_links_one_open on pay_links (member_id) where status = 'open';
create index pay_links_gym on pay_links (gym_id, created_at desc);

-- Refunds the gym makes in Razorpay. The payment itself is never changed.
create table refunds (
  id text primary key,
  gym_id uuid not null references gyms(id) on delete cascade,
  member_id uuid not null,
  payment_id text not null,
  amount int not null check (amount >= 0),
  refunded_on date not null,
  created_at timestamptz not null default now(),
  foreign key (gym_id, member_id) references members (gym_id, id) on delete cascade
);
create index refunds_gym_day on refunds (gym_id, refunded_on);

do $$ declare t text; begin
  foreach t in array array['messages', 'pay_links', 'refunds'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy own_gym on %I using (gym_id = nullif(current_setting(''app.gym_id'', true), '''')::uuid) with check (gym_id = nullif(current_setting(''app.gym_id'', true), '''')::uuid)', t);
    execute format('grant select, insert, update, delete on %I to gym_app', t);
  end loop;
end $$;
revoke update, delete on refunds from gym_app;
