"use server";

import { createClient } from "@/lib/supabase/server";
import { requireTeamViewer } from "@/lib/viewer";
import { settleSeason } from "@/lib/autoSettle";
import { todayInSeoul } from "@/lib/week";

/**
 * "정산완료" 버튼이 호출하는 서버 액션. 자동 정산과 같은 settleSeason을
 * 써서, 어느 쪽으로 정산하든 "다음 시즌 자동 생성"이 똑같이 동작한다.
 */
export async function settleSeasonManually(seasonId: string): Promise<{ ok: boolean }> {
  const { viewer } = await requireTeamViewer();
  if (viewer.teamRole !== "admin") return { ok: false };

  const supabase = await createClient();
  const { data: season } = await supabase
    .from("seasons")
    .select("id, start_date, end_date, entry_fee, refund_per_certification")
    .eq("id", seasonId)
    .eq("team_id", viewer.teamId)
    .lt("end_date", todayInSeoul())
    .maybeSingle();
  if (!season) return { ok: false };

  return { ok: await settleSeason(supabase, viewer.teamId, season) };
}
