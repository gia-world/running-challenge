"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Checkbox } from "@/components/Checkbox";

/** 돈을 주고받았는지 관리자가 표시해두는 체크 — 누르는 즉시 저장하고, 실패하면 되돌린다. */
export function PaymentCheckbox({
  seasonId,
  userId,
  initialChecked,
  label,
}: {
  seasonId: string;
  userId: string;
  initialChecked: boolean;
  label: string;
}) {
  const [checked, setChecked] = useState(initialChecked);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleChange(value: boolean) {
    setChecked(value);
    setIsSaving(true);
    setError(null);

    const payments = createClient().from("season_settlement_payments");
    // 다른 관리자가 이미 체크해둔 행이 있어도 그대로 성공으로 본다.
    const { error: saveError } = value
      ? await payments.upsert(
          { season_id: seasonId, user_id: userId },
          { onConflict: "season_id,user_id", ignoreDuplicates: true },
        )
      : await payments.delete().eq("season_id", seasonId).eq("user_id", userId);

    if (saveError) {
      console.error("[admin/season] payment check failed:", saveError.message);
      setChecked(!value);
      setError("저장에 실패했어요. 다시 시도해주세요.");
    }
    setIsSaving(false);
  }

  return (
    <div className="flex flex-col gap-1">
      <Checkbox checked={checked} onChange={handleChange} disabled={isSaving}>
        {label}
      </Checkbox>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}
