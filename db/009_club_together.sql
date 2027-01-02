-- Club crews: pushing a friend who hasn't gone, and saying when you're going. A gym's own role can't read these.
create table club_pushes (from_id uuid not null references club_people(id) on delete cascade, to_id uuid not null references club_people(id) on delete cascade, day date not null, primary key (to_id, day, from_id), check (from_id <> to_id));
create index club_pushes_from on club_pushes (from_id);
-- One plan each: today or tomorrow. `at` is minutes after midnight. `with_id` is the friend whose time they said "I'm in" to.
create table club_going (person_id uuid primary key references club_people(id) on delete cascade, day date not null, at smallint not null check (at between 300 and 1380), with_id uuid references club_people(id) on delete set null);
create index club_going_with on club_going (with_id);
-- Words waiting for one phone to pick up. The alert itself is empty. A row goes when it's read, or after 4 hours.
create table club_notes (id bigint generated always as identity primary key, endpoint text not null references club_devices(endpoint) on delete cascade, person_id uuid not null references club_people(id) on delete cascade, title text not null, body text not null, at timestamptz not null default now());
create index club_notes_endpoint on club_notes (endpoint, id);
create index club_notes_person on club_notes (person_id);
