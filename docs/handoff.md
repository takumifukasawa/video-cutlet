# Video Cutlet 引き継ぎ

最終更新: 2026-12-18

## 現在地

Chrome 向けの録画・編集・MP4 書き出しをローカルで検証した。新しい clone では `npm ci` と `harness install` で依存と配布物を復元する。

## 状態

| 項目 | 状態 | 出典 |
|---|---|---|
| main の変更 | アプリと harness の導入ファイルを Git で管理。録画素材や比較画像はローカルにのみ保存 | `git status --short -uall` と `git log --oneline -10` |
| 録画・編集 | デモの録画、1.15 倍速の書き出し、配色・言語、パネル配置、文字入力の undo / redo を Chrome で検証済み | `bash .harness/bin/harness check --full` |
| 入力 UI | Steel と Copper に合わせて入力部品・候補一覧・スクロールバーを変更。色指定は RGB と HEX に対応 | [決定 0004](decisions/0004-controls.md) と `studio.spec.ts` |
| UI の共通化 | 実物の部品を確認するページは `/__studio/design.html`。通常時の枠線を整理し、入力エラー・無効・読み取り専用の表示例を追加。ボタン文字の位置を補正。設定は背景クリックでプレビューを取り消す | [デザインガイド](design.md) |
| agent-harness | ローカルに導入済み。Git hook は有効。Codex の deny hook は未信頼 | `bash .harness/bin/harness status` と `bash .harness/bin/harness doctor` |
| 音声と起動 | 効果音の間隔に乱れあり。macOS の起動用アプリは作成済みで Finder からの動作は未確認 | [検証課題](tech-debt.md) |

## NEXT

1. **音のずれを切り分ける** [デモ](http://127.0.0.1:4173/__studio/) →「録画」→ ゲームをクリック → R で録画する。等速の元テイクで音の間隔を先に調べ、その後に書き出し結果を比較する。元テイクにも乱れがあるため、書き出しだけでは原因を特定できない。
2. **起動経路を確認する** Finder → リポジトリ直下の Video Cutlet.app →「デモ」の順に開く。初回起動と同じゲームを再度選んだ場合のサーバー再利用を確認する。

## 未確定事項

- 横長を含む追加サイズの要望がある。16:9 や任意サイズは試作のみ。本体に含める比率、解像度、任意入力の範囲は未決定。
- 本体の配色は Steel と Copper に決定済み。ガイドで Compact / Standard / Comfortable を日本語・英語の見本で比較できる。本体は Standard（本文 12px）のまま。書体と密度は未決定。ローカルの比較資料は `.capture-result/designs/tones.html` にある。
- Electron 移行は検討段階。現時点の起動方式は [決定 0001](decisions/0001-runtime.md) を参照。

## 確認して変更しなかったもの

- [計画の運用](plans/README.md) は継続中の長期計画がないため変更していない。
- [操作ガイド](../README.md) は実装済みの操作を記載済み。今回は内容を変えずに docs と一緒に記録する。
