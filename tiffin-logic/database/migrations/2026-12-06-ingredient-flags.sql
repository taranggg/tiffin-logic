-- Diet-safety flags move from TypeScript only into the database.
--
-- Why: the Jain/vegan audit is a data guarantee, and a guarantee you can only
-- check in application code isn't much of one. With these columns the check is
-- a single SQL query (see tools/db-verify.mts), and adding a root vegetable
-- cannot quietly break the Jain diet.
--
-- Re-runnable: `add column if not exists`.

alter table ingredients add column if not exists is_root_vegetable boolean not null default false;
alter table ingredients add column if not exists is_allium boolean not null default false;
alter table ingredients add column if not exists contains_dairy boolean not null default false;
alter table ingredients add column if not exists contains_egg boolean not null default false;
alter table ingredients add column if not exists contains_meat boolean not null default false;
alter table ingredients add column if not exists contains_honey boolean not null default false;
