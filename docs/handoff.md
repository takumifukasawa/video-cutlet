# Video Cutlet 引き継ぎ

最終更新: 2026-12-21

## 現在地

スタジオとデザインガイドのヘッダーからロゴとアプリ名を外した。スタジオの左端は「録画」から始まる。ブラウザのタブ名は維持する。

vernia-ui を 0.3.6 に固定した。RGB の R が矢印キーと増減ボタンで 1 ずつ変わることを Chrome で確認した（package.json、studio.spec.ts「独自の選択メニューと色入力」）。

変形枠は青い細線、白い四隅、中心の十字に変更。画面プリセットは「全面」のみ。音源はテイク一覧から追加し、既存 BGM の設定は維持する。

入力 UI とデザインガイドの変更は `c48aa8b` まで main に取り込み済み。`takumifukasawa/custom-ui-overhaul` の worktree に未 commit の変更はなく、同じ変更を再度 merge する必要はない。新しい clone では `npm ci` と `harness install` で依存と配布物を復元する。

レイヤー編集と動画の直接操作を統合。変形は表示中の映像レイヤー全体に共通で、音声のみの区間には操作枠を表示しない。操作は [操作ガイド](../README.md)、保存と合成の条件は [受け入れ条件](spec/video-cutlet.md) を参照。文字・画像と従来の BGM は引き続きタイムライン共通。

## 状態

| 項目 | 状態 | 出典 |
|---|---|---|
| 再生ボタン | 再生・停止の両ラベルを同じグリッドに重ね、言語ごとに長い方の幅を確保。切り替えても時刻とシークバーが移動しない | src/Editor.tsx、src/style.css、studio.spec.ts |
| レイヤー | 録画・外部 MP4・音声を個別に配置。最初の映像のサイズを保持し、重なり順を変えても出力寸法が変わらない | src/model.ts、src/media.ts、studio.spec.ts |
| クリップの移動 | Shift ＋横ドラッグで他のクリップの両端にスナップ | [決定 0008](decisions/0008-clip-snap.md)、studio.spec.ts |
| 動画の直接操作 | 編集の停止中に移動・等比拡大縮小・回転できる。タイムライン全体に適用 | [決定 0007](decisions/0007-transform.md) と studio.spec.ts |
| main の変更 | 入力 UI の変更を含む。未追跡の `.task-board/tasks.json` では「input周りの刷新」が doing のまま。Git の取り込み状況とは別に扱う | `git status --short -uall` と `git worktree list`、`git log --oneline -10` |
| 録画・編集 | デモの録画、1.15 倍速の書き出し、配色・言語、パネル配置、文字入力の undo / redo を Chrome で検証済み | `bash .harness/bin/harness check --full` |
| 入力 UI | Steel と Copper に合わせて入力部品・候補一覧・スクロールバーを変更。色指定は RGB と HEX に対応 | [決定 0004](decisions/0004-controls.md) と `studio.spec.ts` |
| UI の共通化 | [デザインガイド](http://127.0.0.1:4173/__studio/design.html) →「音声の操作を比較」で変更前と現行を比較できる。録画・編集の数値、色、スイッチに [vernia-ui を採用](decisions/0006-vernia-studio.md) | [デザインガイド](design.md) と `studio.spec.ts` の表示密度テスト |
| agent-harness | 2.14.0 に更新済み。Git hook は有効。Codex の deny hook は信頼済み。ローカルの .codex/hooks.json は説明キーを description に修正済み。配布元の修正後に差分を再確認する | `bash .harness/bin/harness status` と `bash .harness/bin/harness doctor` |
| 音声と起動 | 効果音の間隔に乱れあり。macOS の起動用アプリは作成済みで Finder からの動作は未確認 | [検証課題](tech-debt.md) |

## NEXT

1. **音のずれを切り分ける** [デモ](http://127.0.0.1:4173/__studio/) →「録画」→ ゲームをクリック → R で録画する。等速の元テイクで音の間隔を先に調べ、その後に書き出し結果を比較する。元テイクにも乱れがあるため、書き出しだけでは原因を特定できない。
2. **起動経路を確認する** Finder → リポジトリ直下の Video Cutlet.app →「デモ」の順に開く。初回起動と同じゲームを再度選んだ場合のサーバー再利用を確認する。

## 未確定事項

- 横長を含む追加サイズの要望がある。16:9 や任意サイズは試作のみ。本体に含める比率、解像度、任意入力の範囲は未決定。
- 本体の配色は Steel と Copper に決定済み。本体は Standard（本文 12px）を使用中。Compact と Comfortable はガイドのみ。書体と密度の最終決定は保留中。ローカルの比較資料は `.capture-result/designs/tones.html` にある。
- Electron 移行は検討段階。現時点の起動方式は [決定 0001](decisions/0001-runtime.md) を参照。

## 確認して変更しなかったもの

- [デザインガイド](design.md) と [受け入れ条件](spec/video-cutlet.md) は現行の入力 UI とガイドの比較範囲を記載済み。
- [検証課題](tech-debt.md) と [調査メモ](learnings.md) は音声と起動に関する追加の調査結果がないため維持した。
