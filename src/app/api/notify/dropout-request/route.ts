import { NextResponse } from "next/server";
import { getAuthUser } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { notifyUserByKakao } from "@/lib/kakao";

// Notifies a team's admins over KakaoTalk when a dropout request comes in.
// Same shape as notify/review-request: re-derives from actual DB state (the
// caller's own pending request) and always responds 200, since the request
// itself already succeeded. The in-app side needs no row here —
// useNotificationData reads pending requests directly.
export async function POST(request: Request) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const seasonId = body?.seasonId;
  if (typeof seasonId !== "string") {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const supabase = createServiceClient();

  const { data: pendingRequest } = await supabase
    .from("season_dropout_requests")
    .select("profiles!user_id(name), seasons(team_id)")
    .eq("season_id", seasonId)
    .eq("user_id", user.id)
    .eq("status", "pending")
    .limit(1)
    .maybeSingle<{ profiles: { name: string } | null; seasons: { team_id: string } | null }>();

  if (!pendingRequest?.seasons) {
    return NextResponse.json({ ok: true });
  }

  const { data: admins } = await supabase
    .from("team_memberships")
    .select("user_id")
    .eq("team_id", pendingRequest.seasons.team_id)
    .eq("role", "admin");

  await Promise.all(
    (admins ?? []).map((admin) =>
      notifyUserByKakao(
        supabase,
        admin.user_id,
        `${pendingRequest.profiles?.name ?? "팀원"}님이 중도하차를 요청했어요. 확인해주세요!`,
        "/admin/review?type=dropout",
      ),
    ),
  );

  return NextResponse.json({ ok: true });
}
