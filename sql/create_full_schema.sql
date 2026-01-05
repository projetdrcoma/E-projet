-- Consolidated bootstrap script for the project database
-- Generated: 2026-01-05
-- Usage:
--  - Run locally with psql (Postgres):
--      psql -h <host> -U <user> -d <database> -f sql/create_full_schema.sql
--  - Or open in Supabase SQL editor and execute the contents in order.
--
-- This script references project SQL files (relative paths). It executes them in a safe order.
-- Verify files exist and adjust the paths if you moved files.
\echo 'Starting consolidated DB bootstrap'

-- 1) Auth / extensions / base objects
\echo 'Running supabase/auth_setup.sql'
\i supabase/auth_setup.sql

-- 2) Core EB / projects / helpers
\echo 'Running supabase/ebs.sql'
\i supabase/ebs.sql

-- 3) Tasks table fixes and related objects
\echo 'Running supabase/fix_tasks_table.sql'
\i supabase/fix_tasks_table.sql

-- 4) Delay / reminders tables and views
\echo 'Running supabase/create_delay_tables_safe.sql'
\i supabase/create_delay_tables_safe.sql
\echo 'Running supabase/create_reminders_table.sql'
\i supabase/create_reminders_table.sql
\echo 'Running supabase/create_delay_stats_view.sql'
\i supabase/create_delay_stats_view.sql

-- 5) Task history and support scripts
\echo 'Running supabase/task_due_date_history.sql'
\i supabase/task_due_date_history.sql
\echo 'Running supabase/restore_delay_tables_fixed.sql'
\i supabase/restore_delay_tables_fixed.sql

-- 6) EB <-> Projects linkage adjustments
\echo 'Running supabase/add_eb_reference_to_projects.sql'
\i supabase/add_eb_reference_to_projects.sql

-- 7) RLS and development policies for tasks (if present)
\echo 'Running supabase/rls_tasks_dev.sql'
\i supabase/rls_tasks_dev.sql

-- 8) Misc and diagnostics (optional)
\echo 'Running supabase/diagnostic_db.sql'
\i supabase/diagnostic_db.sql
\echo 'Running supabase/diagnostic_complet.sql'
\i supabase/diagnostic_complet.sql

-- 9) Apply project-specific migrations
\echo 'Running sql/migrations/2025-10-14-projects-termine-constraints.sql'
\i sql/migrations/2025-10-14-projects-termine-constraints.sql
\echo 'Running sql/migrations/2025-12-23-add-risk-action-fields.sql'
\i sql/migrations/2025-12-23-add-risk-action-fields.sql

-- 10) Final notes
\echo 'Bootstrap complete. Review messages above for any errors.'
