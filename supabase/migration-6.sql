-- Virtus, оновлення 6: анонімна статистика, таблиця Pro, фото прогресу у файловому сховищі.
-- Вставити цілком у Supabase → SQL Editor → Run. Можна запускати повторно.

-- ───────── 1. Анонімна статистика ─────────
-- Один рядок на встановлення на день. Без імен, пошти й записів щоденника.
create table if not exists public.usage_days (
  day date not null,
  install uuid not null,
  lang text,
  platform text,
  version text,
  workouts int not null default 0,
  account boolean not null default false,
  primary key (day, install)
);
alter table public.usage_days enable row level security;
-- політик нема: напряму з застосунку таблицю ніхто не читає і не пише
revoke all on public.usage_days from anon, authenticated;

create or replace function public.usage_ping(p_install uuid, p_lang text, p_platform text, p_version text, p_workout boolean, p_account boolean)
returns void language sql security definer set search_path = public as $$
  insert into public.usage_days (day, install, lang, platform, version, workouts, account)
  values (current_date, p_install, left(p_lang, 8), left(p_platform, 20), left(p_version, 20), case when p_workout then 1 else 0 end, coalesce(p_account, false))
  on conflict (day, install) do update set
    workouts = least(public.usage_days.workouts + case when p_workout then 1 else 0 end, 20),
    account = public.usage_days.account or excluded.account,
    lang = excluded.lang, version = excluded.version;
$$;
revoke all on function public.usage_ping(uuid, text, text, text, boolean, boolean) from public;
grant execute on function public.usage_ping(uuid, text, text, text, boolean, boolean) to anon, authenticated;

-- Зведення по днях: дивитись у Table Editor → usage_daily
create or replace view public.usage_daily with (security_invoker = true) as
  select day,
         count(*) as people,
         count(*) filter (where workouts > 0) as trained,
         sum(workouts) as workouts,
         count(*) filter (where account) as with_account,
         count(*) filter (where platform = 'phone-web') as phone,
         count(*) filter (where platform = 'mac-app') as mac,
         count(*) filter (where platform = 'desktop-web') as browser
  from public.usage_days group by day order by day desc;
revoke all on public.usage_daily from anon, authenticated;

-- ───────── 2. Pro: хто заплатив і до коли ─────────
-- Застосунок лише читає свій рядок. Писати зможе тільки сервер оплати (або ти вручну в Table Editor).
create table if not exists public.entitlements (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null default 'pro',
  valid_until timestamptz not null,
  source text,
  provider_customer_id text,
  updated_at timestamptz not null default now()
);
alter table public.entitlements enable row level security;
drop policy if exists "entitlements: свій" on public.entitlements;
create policy "entitlements: свій" on public.entitlements for select using (user_id = auth.uid());
revoke all on public.entitlements from anon, authenticated;
grant select on public.entitlements to authenticated;

-- ───────── 3. Фото прогресу: файли замість бази ─────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 1500000, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- файл лежить у теці з номером власника: <user id>/<photo id>
drop policy if exists "photos files: свої або учня" on storage.objects;
create policy "photos files: свої або учня" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_coach_of(((storage.foldername(name))[1])::uuid)));
drop policy if exists "photos files: додавати свої" on storage.objects;
create policy "photos files: додавати свої" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "photos files: оновлювати свої" on storage.objects;
create policy "photos files: оновлювати свої" on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "photos files: видаляти свої" on storage.objects;
create policy "photos files: видаляти свої" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
