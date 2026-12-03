create extension if not exists pg_cron;
select cron.schedule('modadobem-expirar-vouchers','*/5 * * * *','select moda_private.expire_vouchers()');
