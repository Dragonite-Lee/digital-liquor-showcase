-- 예약 작업을 매시 정각으로 바꾼다. 한국 시각으로 할 때인지는 ig-bot(isDue)이 정한다.
-- DB의 cron 시간대 설정에 따라 9시간 어긋나는 일을 막는다.
-- 주의: 새 ig-bot을 먼저 배포한 뒤에 적용한다. 예전 함수는 불릴 때마다 게시한다.
create or replace function public.ig_install_cron(p_url text, p_secret text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  cmd text := 'select net.http_post(url := %L, headers := jsonb_build_object(''x-ig-secret'', %L, ''content-type'', ''application/json''), body := %L::jsonb, timeout_milliseconds := 10000)';
begin
  perform cron.schedule('ig-publish', '0 * * * *', format(cmd, p_url, p_secret, '{"action":"publish"}'));
  perform cron.schedule('ig-daily', '0 * * * *', format(cmd, p_url, p_secret, '{"action":"daily"}'));
end;
$$;

-- 이미 설치된 작업은 시각만 바꾼다 (비밀값은 그대로)
select cron.alter_job(job_id := jobid, schedule := '0 * * * *')
from cron.job
where jobname in ('ig-publish', 'ig-daily');
