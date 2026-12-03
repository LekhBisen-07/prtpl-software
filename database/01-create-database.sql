-- =====================================================
--  PRTPL — Step 1 of 2: create the database and app login
--  Run in pgAdmin (Query Tool) while connected to the "postgres" database,
--  or:  psql -U postgres -f 01-create-database.sql
--
--  CHANGE the password below before running. Keep it private.
-- =====================================================

CREATE ROLE prtpl_app LOGIN PASSWORD 'CHANGE_THIS_PASSWORD';

CREATE DATABASE prtpl OWNER prtpl_app;
