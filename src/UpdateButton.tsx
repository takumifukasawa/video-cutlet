import { useEffect, useState } from "react";
import { translate } from "./preferences";

type State = { status: string; version?: string };
declare global {
  interface Window {
    /** Electron のアプリで開いたときだけある。 */
    cutletApp?: {
      onUpdate(listener: (state: State) => void): () => void;
      restart(): void;
    };
  }
}
/** 新しいアプリの準備ができたときだけ出る。 */
export function UpdateButton({ disabled }: { disabled?: boolean }) {
  const [state, setState] = useState<State>({ status: "off" });
  useEffect(() => window.cutletApp?.onUpdate(setState), []);
  if (state.status !== "ready") return null;
  return (
    <button
      className="primary"
      disabled={disabled}
      title={"Video Cutlet " + state.version}
      onClick={() => window.cutletApp!.restart()}
    >
      {translate("再起動して更新", "Restart to update")}
    </button>
  );
}
