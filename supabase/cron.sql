-- Planing Me · revisa cada minuto si hay avisos que enviar.
-- Antes de ejecutarlo: activa las extensiones pg_cron y pg_net (Database → Extensions)
-- y cambia TU_PROYECTO y TU_CRON_SECRET.
select cron.unschedule('planing-me-push') where exists (select 1 from cron.job where jobname = 'planing-me-push');
select cron.schedule('planing-me-push', '* * * * *', $$
  select net.http_post(
    url := 'https://TU_PROYECTO.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer TU_ANON_KEY', 'x-cron-secret', 'TU_CRON_SECRET'),
    body := '{}'::jsonb
  );
$$);
select cron.schedule('planing-me-limpieza', '0 4 * * *', $$ select public.pm_cleanup(); $$);
