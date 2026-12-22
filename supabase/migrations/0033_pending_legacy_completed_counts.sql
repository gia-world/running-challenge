-- 아직 앱에 가입하지 않은 크루원의 앱 도입 전(1~55기) 누적 성공 횟수를
-- 미리 넣어두고, 그 사람이 나중에 팀에 들어오는 순간 자동으로
-- team_memberships.legacy_completed_count(0032)에 붙인다.
--
-- 매칭 키는 이름이다 — 팀에 들어오려면 온보딩에서 실명을 먼저 확정해야
-- 해서(middleware가 name_confirmed 전에는 /join으로 못 가게 막음), 팀에
-- 들어오는 시점의 profiles.name은 항상 사용자가 직접 확인한 실명이다.
-- 공백 차이("김 재현" vs "김재현")로 놓치지 않도록 공백을 모두 지우고 비교한다.
create table legacy_completed_counts (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams (id) on delete cascade,
  name text not null,
  completed_count integer not null check (completed_count >= 0),
  counted_through date not null,
  -- 이 기록이 붙은 사람. 한 번 붙으면 다시 쓰이지 않는다(동명이인이
  -- 나중에 또 들어와도 같은 기록을 두 번 가져가지 않도록).
  claimed_by uuid references profiles (id) on delete set null,
  claimed_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index legacy_completed_counts_team_name_key
  on legacy_completed_counts (team_id, regexp_replace(name, '\s', '', 'g'));

-- 관리용 데이터라 클라이언트에서는 읽지도 쓰지도 않는다(RLS만 켜고 정책 없음).
alter table legacy_completed_counts enable row level security;

create or replace function public.apply_legacy_completed_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_record legacy_completed_counts%rowtype;
begin
  if new.legacy_completed_count is not null then
    return new;
  end if;

  select name into v_name from profiles where id = new.user_id;
  if v_name is null then
    return new;
  end if;

  select * into v_record
  from legacy_completed_counts
  where team_id = new.team_id
    and claimed_by is null
    and regexp_replace(name, '\s', '', 'g') = regexp_replace(v_name, '\s', '', 'g')
  for update;

  if found then
    new.legacy_completed_count := v_record.completed_count;
    new.legacy_completed_through := v_record.counted_through;
    update legacy_completed_counts
      set claimed_by = new.user_id, claimed_at = now()
      where id = v_record.id;
  end if;

  return new;
end;
$$;

create trigger apply_legacy_completed_count
  before insert on team_memberships
  for each row execute function public.apply_legacy_completed_count();
