import { formatWon } from "@/lib/format";
import type { MoneyToSettle } from "@/lib/settlement";
import { PaymentCheckbox } from "./PaymentCheckbox";

/**
 * 참여자 카드의 정산 블록. 환급/상금/벌금/이월을 관리자가 머릿속에서
 * 합치지 않도록 "보낼 돈"과 "받을 돈"만 크게 보여주고, 무엇으로 이뤄진
 * 금액인지는 그 아래 작은 줄로 내린다.
 */
export function SettlementSummary({
  seasonId,
  userId,
  money,
  isFinal,
  isPaid,
  account,
}: {
  seasonId: string;
  userId: string;
  money: MoneyToSettle;
  /** 정산이 끝나 금액이 확정됐는지 — 그 전에는 "예상"으로 표시하고 체크를 숨긴다. */
  isFinal: boolean;
  isPaid: boolean;
  account: string | null;
}) {
  const { toSend, toReceive } = money;
  const suffix = isFinal ? "" : " (예상)";

  return (
    <div className="flex flex-col gap-2 rounded-lg bg-subtle px-3 py-2 text-base">
      {toSend > 0 && (
        <div className="flex flex-col gap-0.5">
          <AmountRow label={`보낼 돈${suffix}`} amount={toSend} />
          <span className="text-sm text-ink-secondary">{money.sendDetail}</span>
          {account ? (
            <span className="text-sm text-ink-secondary">{account}</span>
          ) : (
            <span className="text-sm text-warning">계좌 미등록</span>
          )}
        </div>
      )}

      {toReceive > 0 && (
        <div className="flex flex-col gap-0.5">
          <AmountRow label={`받을 돈${suffix}`} amount={toReceive} />
          <span className="text-sm text-ink-secondary">목표를 채우지 못한 만큼의 벌금</span>
        </div>
      )}

      {toSend === 0 && toReceive === 0 && (
        <span className="font-semibold text-ink-strong">주고받을 돈 없음{suffix}</span>
      )}

      {money.isRenewing && (
        <span className="text-sm text-ink-secondary">참가비는 다음 시즌으로 이월돼요</span>
      )}

      {isFinal && (toSend > 0 || toReceive > 0) && (
        <PaymentCheckbox
          seasonId={seasonId}
          userId={userId}
          initialChecked={isPaid}
          label={
            toSend > 0 && toReceive > 0
              ? "송금과 입금 확인 완료"
              : toSend > 0
                ? "송금 완료"
                : "입금 확인 완료"
          }
        />
      )}
    </div>
  );
}

function AmountRow({ label, amount }: { label: string; amount: number }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-ink">{label}</span>
      <span className="text-lg font-bold text-ink-strong">{formatWon(amount)}</span>
    </div>
  );
}
