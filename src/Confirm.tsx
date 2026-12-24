import { useState } from "react";
import { translate } from "./preferences";

/** 1 回目のクリックで確認の表示に変わり、2 回目で実行する。 */
export function Confirm({
  onClick,
  disabled,
}: {
  onClick: () => void;
  disabled?: boolean;
}) {
  const [check, set] = useState(false);
  return (
    <button
      className={check ? "danger" : ""}
      disabled={disabled}
      onBlur={() => set(false)}
      onClick={() => (check ? onClick() : set(true))}
    >
      {check ? translate("本当に削除", "Confirm") : translate("削除", "Delete")}
    </button>
  );
}
