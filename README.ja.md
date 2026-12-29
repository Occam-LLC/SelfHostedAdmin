<p align="center"><img src="frontend/public/icon-192.png" alt="" width="96"></p>

<h1 align="center">SelfHostedAdmin</h1>

<p align="center">
<a href="https://github.com/Occam-LLC/SelfHostedAdmin/actions/workflows/ci.yml"><img src="https://github.com/Occam-LLC/SelfHostedAdmin/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT"></a>
</p>

<p align="center"><a href="README.md">English</a> · <b>日本語</b> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ko.md">한국어</a></p>

自分の Mac で GitHub self-hosted runner を動かすための Web ダッシュボードです。runner の追加と削除を、ターミナルを使わずに画面から行えます。GitHub で分かるのは runner がオンラインかどうかまでですが、SelfHostedAdmin では「今何をしているか」「これまでの調子はどうか」「マシンが追いついているか」が分かります。

![概要](docs/screenshots/overview.ja.png)

## 機能

- **概要** — 要対応の一覧(停止、通常より大幅に遅いジョブ、失敗、ディスク不足)、実行中のジョブと現在のステップ、直近24時間の状況
- **ジョブ一覧** — 直近30日の全ジョブを25件ずつ表示。期間、結果、runner、ジョブの種類で絞り込み
- **ジョブ詳細** — ステップの結果と所要時間、キャッシュのヒット/ミス、そのジョブだけの**ログ**(実行中はリアルタイム、終了後も30日間保存)
- **分析** — ジョブの種類ごとの成功率、所要時間の中央値・最長・合計、混み合う時間帯
- **runner** — 追加と削除、起動・停止・再起動。状態、バージョン、ディスク使用量の内訳
- **マシン** — CPU 負荷、メモリ、ディスク、runner ごとの使用量
- **設定** — 言語、GitHub との接続、SelfHostedAdmin の更新と再起動
- English、日本語、简体中文、한국어 に対応(既定は英語)
- アプリとしてインストール可能(PWA)、ダークテーマ

## スクリーンショット

### ジョブ詳細

![ジョブ詳細](docs/screenshots/job.png)

### ジョブ一覧

![ジョブ一覧](docs/screenshots/jobs.png)

### 分析

![分析](docs/screenshots/insights.png)

### runner 一覧

![runner 一覧](docs/screenshots/runners.png)

### runner 詳細

![runner 詳細](docs/screenshots/runner.png)

スクリーンショットはすべて架空のデモデータです。

## はじめかた

ジョブを動かす Mac のターミナルに、最初の1回だけ次の行を貼り付けます。必要なら [Bun](https://bun.sh) も入れ、SelfHostedAdmin を今すぐと、以後のログイン時に起動します。この後の操作はすべてブラウザで行います。

```sh
curl -fsSL https://raw.githubusercontent.com/Occam-LLC/SelfHostedAdmin/main/install.sh | bash
```

1. http://localhost:43110/settings を開き、GitHub とつなぎます。画面のボタンから、必要な項目が入力済みの GitHub App 作成画面が開きます。アプリを作ってリポジトリを選べば完了です。コピーや貼り付けは不要で、期限切れもありません。トークンでもつなげます。
2. **runner** の画面で「runner を追加」を選び、リポジトリか組織を入れます。1台が同時に実行できるジョブは1つなので、同時に動かしたい数だけ繰り返します。
3. runner の削除は、その runner の画面でいつでもできます。ジョブを実行中の runner は、終わるまで待ちます。

更新も**設定**の画面から行えます。その間も runner とジョブは止まりません。

既定値は環境変数で変えられます。

| 環境変数      | 既定値                      | 内容                                                                                            |
| ------------- | --------------------------- | ----------------------------------------------------------------------------------------------- |
| `PORT`        | `43110`                     | 待ち受けポート                                                                                  |
| `RUNNERS_DIR` | `~/SelfHostedAdmin-runners` | runner を入れる場所                                                                             |
| `DATA_DIR`    | `~/.selfhostedadmin`        | GitHub App の秘密鍵またはトークン、ジョブのログとキャッシュ結果、削除した runner の記録の保存先 |

## 仕組み

| 表示するもの                     | 読み取り元                                   |
| -------------------------------- | -------------------------------------------- |
| ラベル、GitHub との接続          | GitHub の API                                |
| runner 名・登録先・バージョン    | `.runner`、`bin/`                            |
| 起動中か停止か、実行中か待機中か | `Runner.Listener` / `Runner.Worker` プロセス |
| ジョブ履歴と結果                 | サービスの `stdout.log`                      |
| 現在のジョブとステップ           | `_diag/Worker_*.log`                         |
| ジョブのログ                     | `_diag/pages/`(ジョブの実行中にコピー)       |
| キャッシュのヒット/ミス          | `_diag/pages/`(ジョブの実行中に記録)         |
| runner のディスク使用量          | 各作業フォルダの `du`(最短10分間隔)          |

runner はログを書く前にシークレットを伏せ字にします。SelfHostedAdmin が runner の認証情報ファイルを読むことはありません。GitHub App の秘密鍵やトークンは、自分のユーザーだけが読めるファイルに保存します。GitHub の呼び出しにだけ使い、画面に出し直すこともありません。ただしジョブは同じユーザーで動くため、このファイルを読めます。接続の対象は runner が必要なリポジトリだけにし、信頼できるワークフローだけを動かしてください。

## ほかの端末から使う

サーバー自体には**認証がなく**、`127.0.0.1` だけで待ち受けます。外から使う場合は、Cloudflare Tunnel と Cloudflare Access のように、認証を行うプロキシの後ろに置いてください。認証なしで公開すると、開ける人は誰でもジョブのログを読み、runner を変更できます。アプリとしてのインストールには HTTPS か localhost が必要です。

## 制限

- macOS 専用です。runner は、SelfHostedAdmin を入れたユーザーのサービスとして動きます。
- 1台の runner が同時に実行できるジョブは1つなので、N個のジョブを同時に動かすには runner が N台必要です。作業フォルダは1台ごとに必要です。作業フォルダの外のファイルやポートを共有するジョブは、互いに干渉することがあります。
- 手作業で入れた runner は、ボタン1つで取り込めます。取り込むまで、そのジョブは表示されません。
- runner の内部ログ形式に依存するため、runner の更新で壊れる可能性があります。
- ログが残るのは、SelfHostedAdmin の起動中に実行されたジョブだけです。欠けた部分があるログには、その旨を表示します。ログの保存は30日間、合計1 GB までです。
- キャッシュの結果が残るのは、SelfHostedAdmin の起動中に実行されたジョブだけです。また、`actions/cache` や公式の `setup-*` と同じ形式でログに出すアクションだけが対象です。
- 順番待ちのジョブは表示できません。

## 開発

```sh
bun run dev           # API は :43110、ホットリロードする画面は :5173
bun run demo          # 架空の runner で :43111 に起動(先にビルド)
bun run screenshots   # 手元の Chrome でスクリーンショットを撮り直す(先にビルド)
bun run test
bun run verify        # format・lint・型チェック(clone 直後は先に `bun run codegen`)
```

文言は `frontend/src/i18n/locales/` にあります。`en.ts` が原本で、キーが欠けた言語は型チェックで弾かれます。API の仕様は `/api/docs` で見られます。スキーマを変えたら `bun run codegen` を実行し、`backend/openapi.json` をコミットしてください。設計は [DESIGN.md](./DESIGN.md) にあります。

## ライセンス

MIT — [LICENSE](./LICENSE)
