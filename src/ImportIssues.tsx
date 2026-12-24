import { render, type Take } from "./model";
import { translate } from "./preferences";

let failures: { name: string; reason: string }[] = [];
export function clearFailures() {
  failures = [];
}
export function addFailure(name: string, error: unknown) {
  failures.push({
    name,
    reason: error instanceof Error ? error.message : String(error),
  });
}

/** 読み込めなかったファイルと理由。閉じるか、次に読み込むまで残す。 */
export function ImportFailures() {
  if (!failures.length) return null;
  return (
    <div className="import-failures" role="alert">
      <strong>
        {translate("読み込めませんでした", "Could not be imported")}
      </strong>
      {failures.map(({ name, reason }, i) => (
        <p key={i}>
          <b>{name}</b>
          <br />
          {reason}
        </p>
      ))}
      <button
        onClick={() => {
          clearFailures();
          render();
        }}
      >
        {translate("閉じる", "Dismiss")}
      </button>
    </div>
  );
}

export function LostAudio({ t }: { t: Take }) {
  if (!t.lostAudio) return null;
  return (
    <small className="lost-audio">
      {translate(
        "音声は Chrome で扱えない形式のため、無音になります。音を使うには、音声を AAC に変換して読み込み直してください。",
        "This clip is silent because Chrome cannot decode its audio. To use the sound, convert the audio to AAC and import it again.",
      )}
    </small>
  );
}
