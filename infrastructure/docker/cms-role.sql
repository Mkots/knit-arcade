-- The role of the content management for local development and tests, with the same limits as in production.
create role knit_cms login password 'knit';
revoke all on schema public from public;
create schema cms authorization knit_cms;
