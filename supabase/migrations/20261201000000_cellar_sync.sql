-- 진열장 계정 동기화: 로그인(Apple·Google)한 사용자의 병 정보와 이미지를 계정에 보관한다.
-- 앱이 사용자 토큰으로 직접 읽고 쓴다(본인 것만). 익명 사용자는 쓸 수 없다.
-- 적용: npx supabase db push --remote

create table public.cellar_bottles (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (char_length(id) between 1 and 64),
  -- 앱의 Bottle 객체 그대로 (이름·주종·메모·자리·이미지 파일명). 지운 병은 null
  data jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index cellar_bottles_user_updated on public.cellar_bottles (user_id, updated_at desc);

alter table public.cellar_bottles enable row level security;

-- 로그인 계정(익명 아님)만, 본인 행만
create policy "own cellar read" on public.cellar_bottles for select to authenticated
  using ((select auth.uid()) = user_id and coalesce((select auth.jwt() ->> 'is_anonymous')::boolean, false) = false);
create policy "own cellar insert" on public.cellar_bottles for insert to authenticated
  with check ((select auth.uid()) = user_id and coalesce((select auth.jwt() ->> 'is_anonymous')::boolean, false) = false);
create policy "own cellar update" on public.cellar_bottles for update to authenticated
  using ((select auth.uid()) = user_id and coalesce((select auth.jwt() ->> 'is_anonymous')::boolean, false) = false)
  with check ((select auth.uid()) = user_id);
create policy "own cellar delete" on public.cellar_bottles for delete to authenticated
  using ((select auth.uid()) = user_id);

-- 이미지 저장소: cellar/{user_id}/{파일명}. 비공개, 파일 하나 10MB까지, 이미지만
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cellar', 'cellar', false, 10485760, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "own cellar files read" on storage.objects for select to authenticated
  using (bucket_id = 'cellar' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own cellar files insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'cellar'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and coalesce((select auth.jwt() ->> 'is_anonymous')::boolean, false) = false
  );
create policy "own cellar files update" on storage.objects for update to authenticated
  using (bucket_id = 'cellar' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own cellar files delete" on storage.objects for delete to authenticated
  using (bucket_id = 'cellar' and (storage.foldername(name))[1] = (select auth.uid())::text);
