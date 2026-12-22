-- 정산이 끝난 뒤 관리자가 "이 사람과 돈을 주고받았다"고 표시해두는 기록.
-- 앱은 송금을 직접 하지 않아서, 누구에게 보냈는지 따로 적어둬야 했다.
--
-- season_memberships에 컬럼을 더하지 않고 별도 테이블로 두는 이유:
-- 중도하차한 사람은 season_memberships 행이 지워지지만 돌려줄 돈은
-- 있을 수 있다. 행이 있으면 완료, 없으면 아직이다.
create table season_settlement_payments (
  season_id uuid not null references seasons (id) on delete cascade,
  user_id uuid not null references profiles (id) on delete cascade,
  confirmed_by uuid references profiles (id) on delete set null default auth.uid(),
  confirmed_at timestamptz not null default now(),
  primary key (season_id, user_id)
);

alter table season_settlement_payments enable row level security;

create policy "team admins can manage settlement payments"
  on season_settlement_payments for all
  to authenticated
  using (exists (
    select 1 from seasons s
    where s.id = season_settlement_payments.season_id and is_team_admin(s.team_id)
  ))
  with check (exists (
    select 1 from seasons s
    where s.id = season_settlement_payments.season_id and is_team_admin(s.team_id)
  ));
