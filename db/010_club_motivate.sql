-- Club: winning a missed day back on a rest day, weekly promises, thanks for a push, and telling a crew when someone stops coming.
create table club_moves (person_id uuid not null references club_people(id) on delete cascade, day date not null, kind text not null check (kind in ('walk', 'run', 'room')), started_at timestamptz not null, done_at timestamptz, primary key (person_id, day));
-- `week` is its Monday. A promise can go down only on the day it was made.
create table club_promises (person_id uuid not null references club_people(id) on delete cascade, week date not null, days smallint not null check (days between 1 and 7), made_on date not null, primary key (person_id, week));
alter table club_pushes add column thanked boolean not null default false;
alter table club_crews add column checked_on date;
-- The crew hears once about each run of missed days. `since` is its first missed day.
create table club_rescues (person_id uuid primary key references club_people(id) on delete cascade, since date not null);
