-- Every reminder that was sent, so a gym can see how much was paid after one. The reminders table only keeps the newest.
create table reminder_log (
  gym_id uuid not null references gyms(id) on delete cascade,
  member_id uuid not null,
  list text not null,
  sent_on date not null,
  at timestamptz not null default now(),
  primary key (member_id, list, sent_on),
  foreign key (gym_id, member_id) references members (gym_id, id) on delete cascade
);
create index reminder_log_gym_day on reminder_log (gym_id, sent_on);
insert into reminder_log (gym_id, member_id, list, sent_on, at) select gym_id, member_id, list, sent_on, sent_on::timestamp at time zone 'Asia/Kolkata' from reminders;
alter table reminder_log enable row level security;
create policy own_gym on reminder_log using (gym_id = nullif(current_setting('app.gym_id', true), '')::uuid) with check (gym_id = nullif(current_setting('app.gym_id', true), '')::uuid);
grant select, insert on reminder_log to gym_app;
