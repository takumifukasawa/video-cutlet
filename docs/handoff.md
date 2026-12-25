# Video Cutlet 引き継ぎ

最終更新: 2026-12-25

## 現在地

動画レイヤーごとの変形（計画の段階 6 の先行範囲）を実装した。`project.json` は version 2 になり、以前の形式は開いたときに変換される。[決定 0012](decisions/0012-layer-transform.md) を参照。個別に動かした状態の MP4 は、書き出した映像を見て確認していない（描画はプレビューと共通の `src/draw.ts`）。

プロジェクト一覧で名前変更・複製・削除ができる。削除は macOS のゴミ箱へ移す。[決定 0013](decisions/0013-project-actions.md) と `projects.spec.ts` を参照。

プロジェクトの一覧・作成・切り替えと、`project.json` の version と移行は main に取り込み済み。[決定 0011](decisions/0011-projects.md) と `projects.spec.ts`、`migrate.spec.ts` を参照。ランチャーの「プロジェクト一覧」は未確認。

変形枠は、回転しても四隅の四角と矢印が枠の角に付く。見えている角が 1 つでもあれば、見えない角の四角は出さない。Shift を押している間は移動・拡大縮小・回転と、配置モードの文字・画像の移動がスナップする。main に取り込み済み。[決定 0009](decisions/0009-transform-frame.md) を参照。

スタジオとデザインガイドのヘッダーからロゴとアプリ名を外した。スタジオの左端は「録画」から始まる。ブラウザのタブ名は維持する。

vernia-ui を 0.3.6 に固定した。RGB の R が矢印キーと増減ボタンで 1 ずつ変わることを Chrome で確認した（package.json、studio.spec.ts「独自の選択メニューと色入力」）。

変形枠は青い細線、白い四隅、中心の十字に変更。画面プリセットは「全面」のみ。音源はテイク一覧から追加し、既存 BGM の設定は維持する。

入力 UI とデザインガイドの変更は `c48aa8b` まで main に取り込み済み。`takumifukasawa/custom-ui-overhaul` の worktree に未 commit の変更はなく、同じ変更を再度 merge する必要はない。新しい clone では `npm ci` と `harness install` で依存と配布物を復元する。

レイヤー編集と動画の直接操作を統合。変形は動画レイヤーごとに持ち、音声のみの区間には操作枠を表示しない。操作は [操作ガイド](../README.md)、保存と合成の条件は [受け入れ条件](spec/video-cutlet.md) を参照。BGM は引き続きタイムライン共通。

## 状態

| 項目 | 状態 | 出典 |
|---|---|---|
| 再生ボタン | 再生・停止の両ラベルを同じグリッドに重ね、言語ごとに長い方の幅を確保。切り替えても時刻とシークバーが移動しない | src/Editor.tsx、src/style.css、studio.spec.ts |
| レイヤー | 録画・外部 MP4・音声を個別に配置。最初の映像のサイズを保持し、重なり順を変えても出力寸法が変わらない | src/model.ts、src/media.ts、studio.spec.ts |
| クリップの移動 | Shift ＋横ドラッグで他のクリップの両端にスナップ | [決定 0008](decisions/0008-clip-snap.md)、studio.spec.ts |
| 動画の直接操作 | 編集の停止中に移動・等比拡大縮小・回転できる。選んだ動画レイヤーに適用 | [決定 0007](decisions/0007-transform.md)、[決定 0012](decisions/0012-layer-transform.md)、[決定 0009](decisions/0009-transform-frame.md)、studio.spec.ts |
| main の変更 | 2026-12-24 の変更は push していない。push は利用者の指示を待つ | `git status --short -uall` と `git worktree list`、`git log --oneline -10` |
| 録画・編集 | デモの録画、1.15 倍速の書き出し、配色・言語、パネル配置、文字入力の undo / redo を Chrome で検証済み | `bash .harness/bin/harness check --full` |
| 入力 UI | Steel と Copper に合わせて入力部品・候補一覧・スクロールバーを変更。色指定は RGB と HEX に対応 | [決定 0004](decisions/0004-controls.md) と `studio.spec.ts` |
| UI の共通化 | [デザインガイド](http://127.0.0.1:4173/__studio/design.html) →「音声の操作を比較」で変更前と現行を比較できる。録画・編集の数値、色、スイッチに [vernia-ui を採用](decisions/0006-vernia-studio.md) | [デザインガイド](design.md) と `studio.spec.ts` の表示密度テスト |
| agent-harness | 導入済み。新しいバージョンは、commit していない変更がないときに次の session で自動で取り込まれる | `bash .harness/bin/harness status` と `bash .harness/bin/harness doctor` |
| 音声と起動 | 録音入力の中断時に無音が詰まる問題を修正。macOS の起動用アプリは作成済みで Finder からの動作は未確認 | [検証課題](tech-debt.md) |

## NEXT

1. **拡張の計画の段階 1 を行う** [簡易動画制作ツールへの拡張](plans/active/simple-video-editor.md) を参照。模擬素材では測定済み（計画の「段階 1 の測定」）。実機の画面収録を 1 本ずつ利用者から受け取り、音ずれを含めて確かめる。512MB の上限は解消し、10 分・1.8GB の模擬素材で確認した（[決定 0014](decisions/0014-large-media.md)）。10 分という目標は仮のもので、利用者の確認を待つ。実験と測定には短い動画（10〜60 秒程度）を使う。プレビューの切れ目で映像が消える問題と、再生開始時の点滅も直した（`src/clipVideos.ts`）。同日に、削除して詰める操作、切れ目の音声フェード、読み込み時の検査（[決定 0015](decisions/0015-import-checks.md)）、全体表示と波形（[決定 0016](decisions/0016-timeline-view.md)）を実装した。段階 2 の残り（画面サイズ、寸法の単位）も実装した（[決定 0017](decisions/0017-frame-size.md)）。段階 5 の表示区間と図形も実装した（[決定 0018](decisions/0018-item-range.md)）。字幕（SRT）も実装した（[決定 0019](decisions/0019-subtitles.md)）。クリップごとのフェードも実装した（[決定 0020](decisions/0020-clip-fades.md)）。書き出す範囲も指定できる（[決定 0021](decisions/0021-export-range.md)）。モザイク・矢印・線も実装した（[決定 0022](decisions/0022-mosaic-arrows.md)）。寄りも実装した（[決定 0023](decisions/0023-clip-zoom.md)）。複数選択も実装した（[決定 0024](decisions/0024-multi-select.md)）。ナレーション録音とタップ印も実装した（[決定 0025](decisions/0025-narration-tap.md)）。ここまでは main にマージ済み。続けて、1 行に複数クリップを置くトラックと、映像と共通の重なり順を実装した（[決定 0026](decisions/0026-rows.md)）。段階 6 の残りの、切り取り・埋める・余白のぼかし・図形のつまみも実装した（[決定 0027](decisions/0027-crop-backdrop.md)）。どちらも `takumifukasawa/crop` にあり、main には未マージ。計画の実装は終わり、残りは実機の画面収録、実物のマイク、Finder からの起動の確認。
2. **起動経路を確認する** Finder → リポジトリ直下の Video Cutlet.app →「デモ」の順に開く。ダイアログの「プロジェクト一覧」でブラウザに一覧が出ることも確認する。初回起動と同じゲームを再度選んだ場合のサーバー再利用を確認する。

## 未確定事項

- 本体の配色は Steel と Copper に決定済み。本体は Standard（本文 12px）を使用中。Compact と Comfortable はガイドのみ。書体と密度の最終決定は保留中。ローカルの比較資料は `.capture-result/designs/tones.html` にある。
- Electron 移行は検討段階。現時点の起動方式は [決定 0001](decisions/0001-runtime.md) を参照。

## 確認して変更しなかったもの

- [デザインガイド](design.md) と [受け入れ条件](spec/video-cutlet.md) は現行の入力 UI とガイドの比較範囲を記載済み。
- [検証課題](tech-debt.md) の起動経路は未検証のため維持した。
