# docs 索引

このプロジェクトの永続事実の正本。エージェントも人間も、まずここを読んで必要な doc だけ開く。
索引に無い doc は「存在しないもの」として扱われるので、doc を足したら必ず行を足す（`harness gc` が食い違いを検知する）。
下の表の場所は雛形の既定で、**この索引が正**。既に別の場所にある doc（例: 既存の仕様書）は移さなくてよく、ここに行を足せば流儀どおりになる。
リポジトリの外（チャット・会議・頭の中）にある知識は、ここに書き戻すまで「存在しない」。

| doc | 何が書いてあるか | 更新するタイミング |
|---|---|---|
| [handoff.md](handoff.md) | 現在地。何が済み / 何が途中 / 次の一手 / 順序制約。active な plan への入口 | セッション終了時（session-handoff） |
| [architecture.md](architecture.md) | モジュール境界・依存の向き・機械的に強制している不変条件と、その強制手段 | 境界や不変条件を変えた時 |
| [デザインガイド](design.md) | 寸法・配色・共通部品の選び方、現状の計測から試作・採用までの手順 | UI の基準や部品を変更した時 |
| [plans/](plans/README.md) | 数セッションに跨る作業の計画。進捗・決定ログ込み。`active/` と `completed/` | 着手前に作り、進めるごとに追記 |
| [decisions/](decisions/README.md) | 決定記録（採用案・落選案・理由） | 何かを決めた時 |
| [動画の直接操作](decisions/0007-transform.md) | 動画の倍率と録画サイズを分ける理由 | 変形操作の変更時 |
| [クリップ移動](decisions/0008-clip-snap.md) | スナップの判定条件 | 移動操作の変更時 |
| [動画の変形枠](decisions/0009-transform-frame.md) | 操作枠と基準点の表示 | 変形枠の変更時 |
| [動画レイヤーごとの変形](decisions/0012-layer-transform.md) | 変形値の持ち方、選択とドラッグの決まり、移行 | 変形操作の変更時 |
| [簡易動画制作ツールへの拡張](plans/active/simple-video-editor.md) | 対象素材の拡大、プロジェクト管理、図形などの計画と進捗 | 段階の着手・完了時 |
| [簡易動画制作ツールにする](decisions/0010-simple-video-editor.md) | 位置付け、プロジェクトの保存方法、見送る機能 | 位置付けの変更時 |
| [プロジェクトの切り替え](decisions/0011-projects.md) | データの URL とポートの分け方 | サーバーの変更時 |
| [プロジェクトの名前変更・複製・削除](decisions/0013-project-actions.md) | ID の扱い、素材の複製、ゴミ箱への移動 | プロジェクト操作の変更時 |
| [長い動画の読み書き](decisions/0014-large-media.md) | 素材の保存、範囲読み取り、OPFS への書き出し | 読み込み・書き出しの変更時 |
| [読み込み時の検査](decisions/0015-import-checks.md) | 使えない素材の判定、ビットレートの上限、fps の初期値 | 読み込み・書き出しの変更時 |
| [タイムラインの全体表示と波形](decisions/0016-timeline-view.md) | 倍率、目盛り、波形の計算と保存 | タイムラインの変更時 |
| [画面サイズと寸法の単位](decisions/0017-frame-size.md) | 画面サイズの変更、文字などの寸法、H.264 と HEVC | 書き出し・描画・保存形式の変更時 |
| [入力部品](decisions/0004-controls.md) | Chrome での独自表示と色入力 | 対応ブラウザの変更時 |
| [learnings.md](learnings.md) | 踏んだ罠と対処。ハーネスへ昇格する候補の溜まり場 | 罠を踏んで解決した直後 |
| [tech-debt.md](tech-debt.md) | 既知の負債と返済状況。gc と定期リファクタの対象 | 負債を作った時・返した時 |
| [references/](references/README.md) | 依存ライブラリの仕様抜粋など、外部知識をリポジトリに持ち込んだもの | 外部知識に依存する判断をした時 |
| [spec/](spec/README.md) | 何を作るかの唯一の正。受け入れ条件はここに | 合意が変わった時（会話ではなくここに書き戻す） |
| [roles/](roles/README.md) | 長期タスクの役割分担（統括 / 実装 / レビュー / 機械検査） | 役割の責務を変えた時 |
| [rules/](rules/README.md) | パス限定の規律（サブディレクトリ `AGENTS.md`）の一覧 | 規律を足した時 |
| [Video Cutlet](spec/video-cutlet.md) | 受け入れ条件と検証範囲 | 仕様変更時 |
| [操作ガイド](../README.md) | 起動と操作、保存と検証 | 操作変更時 |

<!-- プロジェクト固有の doc はこの下に追加する。例:
| generated/db-schema.md | スキーマの生成 doc。checks.sh が再生成する | 自動 |
-->
