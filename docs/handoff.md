# Video Cutlet 引き継ぎ

最終更新: 2026-12-29

## 現在地

アプリアイコンは [P4-R](decisions/0028-app-icon.md) に決定した。起動用アプリとブラウザのタブに組み込み済み。比較用の残り 3 案も `docs/brand/` に保管した。

[簡易動画制作ツールへの拡張](plans/active/simple-video-editor.md) の段階 2〜8 を実装し、main に取り込んだ。残りは実機の素材、実物のマイク、Finder からの起動の確認。

タイムラインは、クリップと文字・画像・図形を同じ行に置き、行の順に重ねる（[決定 0026](decisions/0026-rows.md)）。`project.json` は version 5。以前の形式は開いたときに変換され、変換前のファイルは残る。機能ごとの決まりは [索引](README.md) の決定を、操作は [操作ガイド](../README.md)、保存と合成の条件は [受け入れ条件](spec/video-cutlet.md) を参照。

新しい clone では `npm ci` と `harness install` で依存と配布物を復元する。

## 状態

| 項目 | 状態 | 出典 |
|---|---|---|
| 再生ボタン | 再生・停止の両ラベルを同じグリッドに重ね、言語ごとに長い方の幅を確保。切り替えても時刻とシークバーが移動しない | src/Editor.tsx、src/style.css、studio.spec.ts |
| 行と重なり順 | 1 行にクリップと文字・画像・図形を並べられる。最初の映像のサイズを保持し、重なり順を変えても出力寸法が変わらない | [決定 0026](decisions/0026-rows.md)、src/rows.ts、rows.spec.ts |
| クリップの移動 | Shift ＋横ドラッグで他のクリップの両端にスナップ | [決定 0008](decisions/0008-clip-snap.md)、studio.spec.ts |
| 動画の直接操作 | 編集の停止中に移動・等比拡大縮小・回転できる。選んだ動画に適用し、切り取った動画では残した範囲を動かす | [決定 0027](decisions/0027-crop-backdrop.md)、[決定 0007](decisions/0007-transform.md)、[決定 0012](decisions/0012-layer-transform.md)、[決定 0009](decisions/0009-transform-frame.md)、studio.spec.ts |
| main の変更 | 2026-12-24 以降の変更は push していない。push は利用者の指示を待つ | `git rev-list --count origin/main..main` |
| 録画・編集 | デモの録画、1.15 倍速の書き出し、配色・言語、パネル配置、文字入力の undo / redo を Chrome で検証済み | `bash .harness/bin/harness check --full` |
| 入力 UI | Steel と Copper に合わせて入力部品・候補一覧・スクロールバーを変更。色指定は RGB と HEX に対応 | [決定 0004](decisions/0004-controls.md) と `studio.spec.ts` |
| UI の共通化 | [デザインガイド](http://127.0.0.1:4173/__studio/design.html) →「音声の操作を比較」で変更前と現行を比較できる。録画・編集の数値、色、スイッチに [vernia-ui を採用](decisions/0006-vernia-studio.md) | [デザインガイド](design.md) と `studio.spec.ts` の表示密度テスト |
| agent-harness | 導入済み。新しいバージョンは、commit していない変更がないときに次の session で自動で取り込まれる | `bash .harness/bin/harness status` と `bash .harness/bin/harness doctor` |
| Electron のアプリ | main に実装済み。録画、書き出し、偽の GitHub を使った 0.1.0 から 0.1.1 への入れ替えを確認した。「再起動して更新」を押した後に自動で開き直す動作は、ビルドしたアプリでは未確認 | [決定 0029](decisions/0029-electron.md)、[決定 0030](decisions/0030-app-update.md)、electron.spec.ts、updater.spec.ts |
| 音声と起動 | 録音入力の中断時に無音が詰まる問題を修正。macOS の起動用アプリは作成済みで Finder からの動作は未確認 | [検証課題](tech-debt.md) |

## NEXT

1. **実機の画面収録で確かめる** 計画の段階 1。スマホと PC の画面収録を 1 本ずつ利用者から受け取り、音ずれ、再生、書き出しを調べる。模擬素材では測定済み。結果から長さと解像度の目標を決める。実験と測定には短い動画（10〜60 秒程度）を使う。
2. **実物のマイクでナレーションを録る** 編集 → タイムライン →「● ナレーション」で、声と映像の位置が合うかを利用者が確かめる。自動テストは合成した音で行っている（[決定 0025](decisions/0025-narration-tap.md)）。
3. **Electron のアプリを確認する** `npm run dist` で作った `release/mac-arm64/Video Cutlet.app` を「アプリケーション」へ入れ、開く、保存先を選ぶ、録画、書き出しを利用者が確かめる。
4. **最初の Release を出す** main を push した後、[README](../README.md) の「新しいバージョンを出す」の手順で 0.1.0 を公開する。続けて 0.1.1 を出し、入っているアプリが入れ替わるかを確かめる。手元では偽の GitHub を使って入れ替わることを確認済み。GitHub Actions は未実行。push の前に、公開される内容を示して利用者の了承を受ける。

1〜3 は互いに独立している。4 は push の後に行う。すべて終わり、計画の受け入れ条件の残りを満たしたら、計画を `completed/` へ移す。

## 未確定事項

- 対応する動画の長さと解像度の目標（仮に 10 分・2940×1912）。複数の音声トラックがある素材の扱い。[計画](plans/active/simple-video-editor.md) を参照。
- main の push と、最初の Release の公開。2026-12-27 に push の依頼を受けて公開内容の確認を求め、返事を待っている。催促はしない。
- 署名の鍵の控え。利用者に依頼済みで、取ったかは未確認。なくすと配ったアプリを更新できない。鍵の扱いは [決定 0030](decisions/0030-app-update.md) を参照。
- 以前の起動用アプリ（`launcher.mjs`、`make-app.mjs`、`Video Cutlet.command`）を消す時期。Electron のアプリを利用者が確かめてから消す。
- 本体の配色は Steel と Copper に決定済み。本体は Standard（本文 12px）を使用中。Compact と Comfortable はガイドのみ。書体と密度の最終決定は保留中。ローカルの比較資料は `.capture-result/designs/tones.html` にある。

## 確認して変更しなかったもの

- [デザインガイド](design.md) と [受け入れ条件](spec/video-cutlet.md) は現行の入力 UI とガイドの比較範囲を記載済み。
- [検証課題](tech-debt.md) の起動経路は未検証のため維持した。
