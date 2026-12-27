-- 인스타 자동 게시 (docs/IG_AUTOPOST.md). 앱 사용자와는 무관한 운영자용 테이블이다.
-- 정책을 하나도 만들지 않아 앱 키로는 읽지도 쓰지도 못한다. 함수가 secret 키로만 쓴다.
create extension if not exists pg_cron;
create extension if not exists pg_net;

create table public.ig_settings (
  id integer primary key default 1 check (id = 1),
  chat_id bigint,
  her_id bigint,
  his_id bigint
);
insert into public.ig_settings (id) values (1);

create table public.ig_posts (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'photo'
    check (status in ('photo', 'comment', 'composing', 'review', 'approved', 'publishing', 'posted', 'failed', 'dropped')),
  drink jsonb not null,
  theme text not null check (theme in ('watercolor', 'monet', 'vangogh', 'crayon')),
  photo_file_id text,
  art_path text,
  her_comment text,
  his_comment text,
  her_tasted boolean,
  his_tasted boolean,
  -- 답장을 기다리는 봇 메시지 번호
  her_prompt bigint,
  his_prompt bigint,
  name_prompt bigint,
  caption_prompt bigint,
  caption text,
  slides text[],
  media_id text,
  error text,
  approved_at timestamptz,
  posted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 만드는 중인 게시물은 한 번에 하나
create unique index ig_posts_one_active on public.ig_posts ((true))
  where status in ('photo', 'comment', 'composing', 'review');

create trigger ig_posts_touch before update on public.ig_posts
  for each row execute function public.touch_updated_at();

alter table public.ig_settings enable row level security;
alter table public.ig_posts enable row level security;
revoke all on public.ig_settings, public.ig_posts from anon, authenticated;
grant select, insert, update, delete on public.ig_settings, public.ig_posts to service_role;

-- 카드 이미지. 인스타가 주소로 가져가야 해서 공개 버킷이다 (경로에 추측 못 할 uuid가 들어간다).
insert into storage.buckets (id, name, public, file_size_limit)
values ('ig', 'ig', true, 10485760)
on conflict (id) do nothing;

-- 예약 작업 등록. ig-bot의 setup이 부른다. 같은 이름이면 덮어쓴다. 시각은 UTC (한국 = UTC+9).
create function public.ig_install_cron(p_url text, p_secret text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  cmd text := 'select net.http_post(url := %L, headers := jsonb_build_object(''x-ig-secret'', %L, ''content-type'', ''application/json''), body := %L::jsonb, timeout_milliseconds := 10000)';
begin
  -- 월·수·금 저녁 8시: 게시
  perform cron.schedule('ig-publish', '0 11 * * 1,3,5', format(cmd, p_url, p_secret, '{"action":"publish"}'));
  -- 매일 낮 12시: 재고 확인, 새 술 추천
  perform cron.schedule('ig-daily', '0 3 * * *', format(cmd, p_url, p_secret, '{"action":"daily"}'));
end;
$$;
revoke all on function public.ig_install_cron(text, text) from public, anon, authenticated;
grant execute on function public.ig_install_cron(text, text) to service_role;
