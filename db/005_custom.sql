-- Gyms can ask us to build an app only for them.
alter table requests drop constraint requests_kind_check;
alter table requests add constraint requests_kind_check check (kind in ('demo', 'premium', 'custom', 'website', 'password'));
