"use client";

import { useState } from "react";
import { Button } from "@/components/Button";
import { Input } from "@/components/Input";
import { Radio } from "@/components/Radio";
import { Textarea } from "@/components/Textarea";
import { BottomSheet } from "@/components/BottomSheet";
import { formatWon } from "@/lib/format";

/**
 * Shared "누군가 시즌을 그만두는데 정산액을 관리자가 직접 정한다" modal —
 * used both when approving a dropout request (admin/dropout) and when an
 * admin cancels someone's participation directly with no prior request
 * (ParticipantToggle). Both are the same decision (settlement amount +
 * optional note, then some caller-specific write), just reached from
 * different starting points, so the form itself lives here once.
 */
export function SettlementSheet({
  title,
  description,
  confirmLabel,
  confirmVariant = "primary",
  maxAmount = null,
  onConfirm,
  onRemoveMistake,
  onClose,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  confirmVariant?: "primary" | "danger";
  /**
   * Caps the amount at the season's own entry fee, when it has one — a
   * dropout's refund is otherwise a free-typed number with no upper bound,
   * and one bigger than the entry fee makes (entryFee - refund) negative
   * for that person, dragging down (or flipping negative) the prize pool
   * everyone else's share is computed from. `null` when the season has no
   * entry fee to check against (정산 기능 off), where any amount is fine.
   */
  maxAmount?: number | null;
  /** Return an error message to show and keep the sheet open; return nothing on success (the caller closes/refreshes). */
  onConfirm: (settlementAmount: number | null, adminNote: string | null) => Promise<string | void>;
  /** 넘기면 "잘못 추가했어요" 선택지가 함께 나온다 — 금액 없이 참여만 지우는 경우. */
  onRemoveMistake?: () => Promise<string | void>;
  onClose: () => void;
}) {
  const [settlementAmount, setSettlementAmount] = useState("");
  const [adminNote, setAdminNote] = useState("");
  const [isMistake, setIsMistake] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    if (isMistake && onRemoveMistake) {
      await submit(onRemoveMistake);
      return;
    }

    const trimmed = settlementAmount.trim();
    const amount = trimmed ? Number(trimmed) : null;
    if (trimmed && (Number.isNaN(amount) || (amount ?? 0) < 0)) {
      setError("정산액을 올바르게 입력해주세요.");
      return;
    }
    if (amount != null && maxAmount != null && amount > maxAmount) {
      setError(`정산액은 참가비(${formatWon(maxAmount)})를 넘을 수 없어요.`);
      return;
    }
    await submit(() => onConfirm(amount, adminNote.trim() || null));
  }

  async function submit(action: () => Promise<string | void>) {
    setIsSubmitting(true);
    setError(null);

    const errorMessage = await action();
    if (errorMessage) {
      setError(errorMessage);
      setIsSubmitting(false);
    }
  }

  return (
    <BottomSheet onClose={onClose}>
      <div className="flex flex-col gap-3">
        <div>
          <h2 className="text-lg font-bold text-ink-strong">{title}</h2>
          <p className="mt-1 text-base text-ink-secondary">
            {isMistake
              ? "정산 없이 참여자에서만 빼요. 받은 참가비가 있으면 직접 돌려주세요."
              : description}
          </p>
        </div>
        {onRemoveMistake && (
          <div className="flex flex-col items-start gap-2">
            <Radio
              checked={!isMistake}
              onChange={() => {
                setIsMistake(false);
                setError(null);
              }}
              disabled={isSubmitting}
            >
              중간에 그만둬요
            </Radio>
            <Radio
              checked={isMistake}
              onChange={() => {
                setIsMistake(true);
                setError(null);
              }}
              disabled={isSubmitting}
            >
              잘못 추가했어요
            </Radio>
          </div>
        )}
        {!isMistake && (
          <>
            <Input
              type="number"
              label="정산액 (원, 비워두면 정산 없음)"
              value={settlementAmount}
              onChange={(e) => setSettlementAmount(e.target.value)}
              placeholder="예: 30000"
            />
            <Textarea
              value={adminNote}
              onChange={setAdminNote}
              placeholder="메모 (선택)"
              maxLength={200}
            />
          </>
        )}
        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="flex gap-2">
          <Button
            variant={confirmVariant}
            size="auto"
            className="flex-1"
            onClick={handleConfirm}
            disabled={isSubmitting}
          >
            {confirmLabel}
          </Button>
          <Button
            variant="secondary"
            size="auto"
            className="flex-1"
            onClick={onClose}
            disabled={isSubmitting}
          >
            닫기
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
