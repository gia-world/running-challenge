import { WEEKLY_GOAL } from "./week";
import { formatWon } from "./format";
import type { WeekStat } from "./seasonStats";

export type ParticipantSettlement = {
  /** Certifications counted toward refund — capped per week at WEEKLY_GOAL. */
  refundableCount: number;
  refund: number;
  /** Succeeded every week of the season. */
  isCompleted: boolean;
};

/** Per-week-capped refund: a week that overshoots WEEKLY_GOAL still only refunds WEEKLY_GOAL certifications. */
export function computeParticipantSettlement(
  weeks: WeekStat[],
  entryFee: number,
  refundPerCertification: number,
): ParticipantSettlement {
  const refundableCount = weeks.reduce(
    (sum, week) => sum + Math.min(week.achieved, WEEKLY_GOAL),
    0,
  );
  const refund = Math.min(refundableCount * refundPerCertification, entryFee);
  const isCompleted = weeks.every((week) => week.isSuccess);
  return { refundableCount, refund, isCompleted };
}

/** How many certifications a full completer (every week at WEEKLY_GOAL) racks up across a season of this length. */
export function maxRefundableCertifications(weekCount: number): number {
  return WEEKLY_GOAL * weekCount;
}

/**
 * Suggests the sibling of whichever fee field an admin just typed into, so
 * a full completer's refund comes out to exactly the entry fee (the
 * relationship the app's own defaults already follow: 24,000원 참가비 ÷
 * 2,000원 단가 = 12회, a 4주 시즌의 3회×4주). Rounded to each field's own
 * input step so the suggestion stays a clean number — not meant to be
 * exact, just a starting point the admin can still overwrite (e.g. to
 * build in a base amount that's never refunded on top of the per-cert rate).
 */
export function deriveRefundPerCertification(entryFee: number, weekCount: number): number {
  const maxCerts = maxRefundableCertifications(weekCount);
  if (maxCerts <= 0) return 0;
  return Math.round(entryFee / maxCerts / 500) * 500;
}

export function deriveEntryFee(refundPerCertification: number, weekCount: number): number {
  return (
    Math.round((refundPerCertification * maxRefundableCertifications(weekCount)) / 1000) * 1000
  );
}

/**
 * Prize pool is what non-완주자 leave on the table (entryFee - their refund),
 * split evenly among 완주자. A completer's own leftover is always 0, so
 * summing over every participant (not just non-completers) gives the same
 * total and avoids filtering twice.
 */
export function computePrizeShare(settlements: ParticipantSettlement[], entryFee: number): number {
  const completedCount = settlements.filter((s) => s.isCompleted).length;
  if (completedCount === 0) return 0;

  const pool = settlements.reduce((sum, s) => sum + (entryFee - s.refund), 0);
  return Math.floor(pool / completedCount);
}

export type SettlementParticipantInput = {
  userId: string;
  /** Currently a member of season_memberships (not a formula input on its own, but decides which branch applies below). */
  isParticipant: boolean;
  dropoutStatus: "pending" | "approved" | "rejected" | null;
  dropoutSettlementAmount: number | null;
  weeks: WeekStat[];
};

export type SeasonSettlements = {
  byUserId: Map<string, ParticipantSettlement>;
  prizeShare: number;
};

/**
 * The whole-season settlement pass — every participant's refund plus the
 * shared prize share, computed together since the pool is split across
 * everyone at once. Single source of truth for both the admin season page
 * and a participant's own season report, so the two can never drift.
 *
 * An "approved dropout" only overrides the formula while the person is
 * actually gone (isParticipant false) — an admin can re-add someone after
 * approving their dropout (undoing a mistake within the join window), and
 * once they're back as a real participant the stale old decision shouldn't
 * keep overriding what they've certified since.
 */
export function computeSeasonSettlements(
  participants: SettlementParticipantInput[],
  entryFee: number,
  refundPerCertification: number,
  hasFees: boolean,
): SeasonSettlements {
  const byUserId = new Map<string, ParticipantSettlement>();

  for (const p of participants) {
    const isDroppedOut = p.dropoutStatus === "approved" && !p.isParticipant;
    if (isDroppedOut) {
      byUserId.set(p.userId, {
        refundableCount: 0,
        refund: Number(p.dropoutSettlementAmount ?? 0),
        isCompleted: false,
      });
    } else if (hasFees && p.isParticipant) {
      byUserId.set(
        p.userId,
        computeParticipantSettlement(p.weeks, entryFee, refundPerCertification),
      );
    }
  }

  const prizeShare = computePrizeShare(Array.from(byUserId.values()), entryFee);
  return { byUserId, prizeShare };
}

export type MoneyToSettle = {
  /** 관리자가 이 사람에게 보낼 돈. */
  toSend: number;
  /** 관리자가 이 사람에게서 받을 돈(벌금). */
  toReceive: number;
  /** toSend가 무엇으로 이뤄졌는지 — 예: "환급 24,000원 + 상금 3,000원". */
  sendDetail: string;
  isRenewing: boolean;
};

/**
 * 한 사람의 정산을 "실제로 오가는 돈"으로 바꾼다. 연장한 사람은 참가비가
 * 다음 시즌으로 넘어가니 상금만 보내고, 못 돌려받는 몫은 벌금으로 받는다.
 * 연장하지 않은 사람은 환급액과 상금을 한 번에 보내고 받을 돈은 없다.
 */
export function computeMoneyToSettle(
  settlement: ParticipantSettlement,
  prizeShare: number,
  entryFee: number,
  { isRenewing, isDroppedOut }: { isRenewing: boolean; isDroppedOut: boolean },
): MoneyToSettle {
  const prize = settlement.isCompleted ? prizeShare : 0;

  if (isRenewing) {
    return {
      toSend: prize,
      toReceive: Math.max(entryFee - settlement.refund, 0),
      sendDetail: "상금",
      isRenewing,
    };
  }

  return {
    toSend: settlement.refund + prize,
    toReceive: 0,
    sendDetail: isDroppedOut
      ? "중도하차 정산액"
      : prize > 0
        ? `환급 ${formatWon(settlement.refund)} + 상금 ${formatWon(prize)}`
        : "환급",
    isRenewing,
  };
}
