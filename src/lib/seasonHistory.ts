import type { SupabaseClient } from "@supabase/supabase-js";
import { computeSeasonWeeklyStats, emptyMemberSeasonStats } from "./seasonStats";
import { seasonWeekCount } from "./season";

export type SeasonHistoryEntry = {
  id: string;
  start_date: string;
  end_date: string;
  participantCount: number;
  completedCount: number;
  viewerParticipated: boolean;
  viewerCompleted: boolean;
};

export type TeamSeasonHistory = {
  seasons: SeasonHistoryEntry[];
  completedCountByUserId: Map<string, number>;
  participatedUserIds: Set<string>;
};

/**
 * Every CONCLUDED season a team has run, each with team-wide participant/완주
 * counts plus this viewer's own record — and, across all of it, a lifetime
 * completed-season tally per user (what the season success badge is based
 * on), seeded with each member's hand-kept pre-app count where one exists
 * (team_memberships.legacy_completed_count). The currently active season is
 * deliberately excluded — badges and history are a record of seasons that have already ended, not a live
 * projection of the one still in progress. Runs one query pair per season,
 * so it scales with how many seasons a team has ever run, not with team size.
 */
export async function computeTeamSeasonHistory(
  supabase: SupabaseClient,
  teamId: string,
  viewerId: string,
  excludeSeasonId: string | null,
): Promise<TeamSeasonHistory> {
  let query = supabase
    .from("seasons")
    .select("id, start_date, end_date")
    .eq("team_id", teamId)
    .order("start_date", { ascending: false });
  if (excludeSeasonId) {
    query = query.neq("id", excludeSeasonId);
  }
  const [{ data: seasonsRaw }, { data: legacyRows }] = await Promise.all([
    query,
    supabase
      .from("team_memberships")
      .select("user_id, legacy_completed_count, legacy_completed_through")
      .eq("team_id", teamId)
      .not("legacy_completed_count", "is", null),
  ]);

  // Hand-kept 누적 성공 counts from before the app existed (1~55기), each
  // valid through a cutoff date — see migration 0032. Seeds the tally so
  // app-tracked seasons after the cutoff stack on top.
  const legacyByUserId = new Map<string, { count: number; through: string }>();
  for (const row of legacyRows ?? []) {
    legacyByUserId.set(row.user_id, {
      count: row.legacy_completed_count,
      through: row.legacy_completed_through,
    });
  }

  const completedCountByUserId = new Map<string, number>();
  for (const [userId, legacy] of legacyByUserId) {
    completedCountByUserId.set(userId, legacy.count);
  }
  const participatedUserIds = new Set<string>();

  const seasons = await Promise.all(
    (seasonsRaw ?? []).map(async (season) => {
      const [{ data: seasonMemberships }, weeklyStats] = await Promise.all([
        supabase.from("season_memberships").select("user_id").eq("season_id", season.id),
        computeSeasonWeeklyStats(supabase, season.id, season.start_date, season.end_date),
      ]);
      const weekCount = seasonWeekCount(season.start_date, season.end_date);

      const participantIds = (seasonMemberships ?? []).map((m) => m.user_id);
      let completedCount = 0;
      let viewerCompleted = false;

      for (const userId of participantIds) {
        participatedUserIds.add(userId);
        const weeks = (weeklyStats.get(userId) ?? emptyMemberSeasonStats(weekCount)).weeks;
        const completed = weeks.every((w) => w.isSuccess);
        if (completed) {
          completedCount += 1;
          // A legacy count already includes every season that ended on or
          // before its cutoff (e.g. 53~55기, run in the app but also in the
          // hand-kept 1~55기 tally) — only add seasons after it.
          const legacy = legacyByUserId.get(userId);
          if (!legacy || season.end_date > legacy.through) {
            completedCountByUserId.set(userId, (completedCountByUserId.get(userId) ?? 0) + 1);
          }
          if (userId === viewerId) viewerCompleted = true;
        }
      }

      return {
        id: season.id,
        start_date: season.start_date,
        end_date: season.end_date,
        participantCount: participantIds.length,
        completedCount,
        viewerParticipated: participantIds.includes(viewerId),
        viewerCompleted,
      };
    }),
  );

  return { seasons, completedCountByUserId, participatedUserIds };
}
