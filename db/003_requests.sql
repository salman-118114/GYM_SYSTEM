-- Gyms no longer get a website from us. We ask if they have one instead, and build it separately if they want it.
-- (gyms.site and gyms.site_status stay unused, so the version before this one still runs.)
alter table gyms drop column domain, drop column domain_on,   -- never used by a real gym
  add column ask_site_at timestamptz;                         -- when to ask next; empty means never again
update gyms set ask_site_at = created_at + interval '3 days';
alter table gyms alter column ask_site_at set default now() + interval '3 days';

alter table requests drop constraint requests_kind_check;
alter table requests add constraint requests_kind_check check (kind in ('demo', 'premium', 'website', 'password'));

-- Alerts on our own phones and computers when a request arrives.
create table admin_devices (endpoint text primary key, created_at timestamptz not null default now());
create table server_keys (name text primary key, value jsonb not null);
