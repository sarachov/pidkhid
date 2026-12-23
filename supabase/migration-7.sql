-- Virtus, оновлення 7: стеля для анонімної статистики (щоб ніхто не забив базу) і журнал збоїв.
-- Вставити цілком у Supabase → SQL Editor → Run. Можна запускати повторно.

-- ───────── 1. Статистика: не більше 20 000 нових позначок на день, тільки відомі значення ─────────
create or replace function public.usage_ping(p_install uuid, p_lang text, p_platform text, p_version text, p_workout boolean, p_account boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_install is null then return; end if;
  -- рядок цього встановлення на сьогодні вже є: лише оновлюємо
  if exists (select 1 from public.usage_days where day = current_date and install = p_install) then
    update public.usage_days set
      workouts = least(workouts + case when p_workout then 1 else 0 end, 20),
      account = account or coalesce(p_account, false)
    where day = current_date and install = p_install;
    return;
  end if;
  if (select count(*) from public.usage_days where day = current_date) >= 20000 then return; end if;
  insert into public.usage_days (day, install, lang, platform, version, workouts, account)
  values (current_date, p_install,
    case when p_lang in ('uk','en','es','de','pl','fr','pt') then p_lang else null end,
    case when p_platform in ('phone-web','desktop-web','mac-app','ios','android','check') then p_platform else 'other' end,
    left(regexp_replace(coalesce(p_version, ''), '[^0-9A-Za-z.\-]', '', 'g'), 12),
    case when p_workout then 1 else 0 end, coalesce(p_account, false))
  on conflict (day, install) do nothing;
  -- докладні рядки старші за 400 днів не тримаємо
  if random() < 0.01 then delete from public.usage_days where day < current_date - 400; end if;
end $$;
revoke all on function public.usage_ping(uuid, text, text, text, boolean, boolean) from public;
grant execute on function public.usage_ping(uuid, text, text, text, boolean, boolean) to anon, authenticated;

-- ───────── 2. Журнал збоїв: текст помилки, версія, пристрій. Без імен і записів ─────────
create table if not exists public.error_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  message text not null,
  platform text,
  version text,
  lang text
);
alter table public.error_log enable row level security;
revoke all on public.error_log from anon, authenticated;

create or replace function public.log_error(p_message text, p_platform text, p_version text, p_lang text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_message is null or length(p_message) = 0 then return; end if;
  -- не більше 500 записів на день
  if (select count(*) from public.error_log where at >= current_date) >= 500 then return; end if;
  insert into public.error_log (message, platform, version, lang)
  values (left(p_message, 900), left(coalesce(p_platform, ''), 20), left(coalesce(p_version, ''), 12), left(coalesce(p_lang, ''), 8));
  if random() < 0.02 then delete from public.error_log where at < now() - interval '90 days'; end if;
end $$;
revoke all on function public.log_error(text, text, text, text) from public;
grant execute on function public.log_error(text, text, text, text) to anon, authenticated;
