-- Club crews, reminders, and where people came from. Like the rest of the Club, a gym's own role can't read these.
alter table club_people
  -- Goes in links people share. It is not their QR code, because that one can open a gym's gate.
  add column invite text not null default substr(replace(gen_random_uuid()::text, '-', ''), 1, 10) unique,
  add column by_friend boolean not null default false,
  add column remind_hour smallint check (remind_hour between 5 and 22),
  add column reminded_on date;
create table club_crews (id uuid primary key default gen_random_uuid(), name text not null, code text not null unique, created_at timestamptz not null default now());
-- One crew each. Whoever has been in a crew the longest looks after it.
create table club_crew_people (person_id uuid primary key references club_people(id) on delete cascade, crew_id uuid not null references club_crews(id) on delete cascade, joined_at timestamptz not null default clock_timestamp());
create index club_crew_people_crew on club_crew_people (crew_id, joined_at);
-- A phone that gets reminders. Signing out there, or a new password, removes it.
create table club_devices (endpoint text primary key, person_id uuid not null references club_people(id) on delete cascade, session text not null references club_sessions(token_hash) on delete cascade, created_at timestamptz not null default now());
create index club_devices_person on club_devices (person_id);
create index club_devices_session on club_devices (session);
