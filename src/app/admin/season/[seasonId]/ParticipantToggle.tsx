"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/Button";
import { SettlementSheet } from "@/components/SettlementSheet";

/**
 * "참여 취소" no longer just deletes the membership — since it ends someone's
 * participation exactly like an approved dropout request does, it goes
 * through the same admin-decides-settlement step (SettlementSheet, shared
 * with admin/dropout's approve flow). When the member already has a
 * pending dropout request, confirming here resolves that request
 * (approved) instead of creating a second, stray one; otherwise this
 * cancellation IS the (admin-initiated) dropout decision.
 *
 * 단, 잘못 추가한 사람을 빼는 건 중도하차가 아니다 — 시트에서 "잘못
 * 추가했어요"를 고르면 정산 기록을 남기지 않아서 상금에 영향이 없다.
 */
export function ParticipantToggle({
  seasonId,
  userId,
  memberName,
  initialIsParticipant,
  pendingDropoutRequestId = null,
  maxSettlementAmount = null,
  canRemoveAsMistake = false,
}: {
  seasonId: string;
  userId: string;
  memberName: string;
  initialIsParticipant: boolean;
  pendingDropoutRequestId?: string | null;
  /** The season's own entry fee, when it has one — caps the settlement amount so it can't exceed it. */
  maxSettlementAmount?: number | null;
  /** "잘못 추가했어요"를 보여줄지 — 시즌 첫 주까지, 인정된 인증이 없는 사람만. */
  canRemoveAsMistake?: boolean;
}) {
  const router = useRouter();
  const [isParticipant, setIsParticipant] = useState(initialIsParticipant);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function addParticipant() {
    setIsSubmitting(true);
    const supabase = createClient();
    await supabase.from("season_memberships").insert({ season_id: seasonId, user_id: userId });
    setIsParticipant(true);
    setIsSubmitting(false);
    router.refresh();
  }

  async function confirmCancel(settlementAmount: number | null, adminNote: string | null) {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const decision = {
      status: "approved" as const,
      settlement_amount: settlementAmount,
      admin_note: adminNote,
      decided_by: user?.id,
      decided_at: new Date().toISOString(),
    };

    const { error: decisionError } = pendingDropoutRequestId
      ? await supabase
          .from("season_dropout_requests")
          .update(decision)
          .eq("id", pendingDropoutRequestId)
      : await supabase
          .from("season_dropout_requests")
          .insert({ season_id: seasonId, user_id: userId, ...decision });

    if (decisionError) return "처리에 실패했어요. 다시 시도해주세요.";

    const { error: deleteError } = await supabase
      .from("season_memberships")
      .delete()
      .eq("season_id", seasonId)
      .eq("user_id", userId);

    if (deleteError) return "참여 취소에 실패했어요. 다시 시도해주세요.";

    setIsParticipant(false);
    setIsCancelling(false);
    router.refresh();
  }

  /** 잘못 추가한 사람은 중도하차가 아니니, 정산 기록 없이 참여만 지운다. */
  async function removeMistake() {
    const supabase = createClient();
    const { error } = await supabase
      .from("season_memberships")
      .delete()
      .eq("season_id", seasonId)
      .eq("user_id", userId);

    if (error) return "참여 취소에 실패했어요. 다시 시도해주세요.";

    setIsParticipant(false);
    setIsCancelling(false);
    router.refresh();
  }

  if (!isParticipant) {
    return (
      <Button size="pill" onClick={addParticipant} disabled={isSubmitting}>
        참여 추가
      </Button>
    );
  }

  return (
    <>
      <Button
        size="pill"
        variant="secondary"
        onClick={() => setIsCancelling(true)}
        disabled={isSubmitting}
      >
        참여 취소
      </Button>

      {isCancelling && (
        <SettlementSheet
          title={`${memberName}님 참여 취소`}
          description="참여를 취소하면 정산액이 자동으로 계산되지 않아요. 직접 정해주세요."
          confirmLabel="취소 확정"
          confirmVariant="danger"
          maxAmount={maxSettlementAmount}
          onConfirm={confirmCancel}
          onRemoveMistake={
            canRemoveAsMistake && !pendingDropoutRequestId ? removeMistake : undefined
          }
          onClose={() => setIsCancelling(false)}
        />
      )}
    </>
  );
}
