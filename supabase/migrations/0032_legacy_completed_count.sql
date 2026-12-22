-- 앱 도입 전(1기~55기) 카톡방에서 손으로 관리하던 누적 성공(완주) 횟수를
-- 현황판 뱃지에 이어 붙이기 위한 컬럼.
--
-- 앱은 원래 누적 성공 횟수를 저장하지 않고 앱 안의 시즌 기록으로 매번
-- 계산했다 — 그런데 앱으로 운영한 시즌은 53기부터라 그 이전 기록이 전부
-- 빠져 있었다. legacy_completed_count는 "legacy_completed_through까지
-- 끝난 시즌을 전부 반영한" 누적 횟수이고, 현황판은 여기에 그 날짜 이후에
-- 끝난 시즌의 앱 완주 횟수만 더한다(53~55기처럼 이미 PDF 숫자에 포함된
-- 앱 시즌을 두 번 세지 않도록).
--
-- 둘 다 null이면 지금처럼 앱 기록만으로 계산한다.
alter table team_memberships
  add column legacy_completed_count integer,
  add column legacy_completed_through date,
  add constraint team_memberships_legacy_completed_pair check (
    (legacy_completed_count is null) = (legacy_completed_through is null)
  ),
  add constraint team_memberships_legacy_completed_nonnegative check (
    legacy_completed_count is null or legacy_completed_count >= 0
  );

-- 덮어쓰기 직전에 앱이 계산하던 누적 완주 횟수 스냅샷 — 되돌려야 할 때를
-- 대비한 보관용이라 앱에서는 읽지 않는다(RLS만 켜고 정책 없음 = 클라이언트
-- 접근 불가).
create table completed_count_backup_20261222 (
  user_id uuid primary key references profiles (id) on delete cascade,
  name text not null,
  app_completed_count integer not null,
  seasons_joined integer not null,
  backed_up_at timestamptz not null default now()
);

alter table completed_count_backup_20261222 enable row level security;
