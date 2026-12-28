<p align="center"><img src="frontend/public/icon-192.png" alt="" width="96"></p>

<h1 align="center">SelfHostedAdmin</h1>

<p align="center">
<a href="https://github.com/Occam-LLC/SelfHostedAdmin/actions/workflows/ci.yml"><img src="https://github.com/Occam-LLC/SelfHostedAdmin/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT"></a>
</p>

<p align="center"><a href="README.md">English</a> · <b>日本語</b> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ko.md">한국어</a></p>

自分のマシンで動かしている GitHub self-hosted runner のための Web ダッシュボードです。GitHub で分かるのは runner がオンラインかどうかまでですが、SelfHostedAdmin では「今何をしているか」「これまでの調子はどうか」「マシンが追いついているか」が分かります。runner のローカルファイルとプロセスを読むので、**GitHub のトークンは要りません**。

![概要](docs/screenshots/overview.ja.png)

## 機能

- **概要** — 要対応の一覧(停止、通常より大幅に遅いジョブ、失敗、ディスク不足)、各 runner の現在のステップと進み具合、直近24時間の状況
- 実行中ジョブが通った**ステップ**の結果と所要時間、**キャッシュ**のヒット/ミス
- 実行中ジョブの**リアルタイムログ**
- 期間と結果で絞り込める**履歴**(GitHub の実行ページへのリンク付き)
- **分析** — ジョブごとの成功率、所要時間の中央値・最長・合計、混み合う時間帯
- **マシン** — CPU 負荷、メモリ、ディスク、runner が使っている容量、runner の設置場所
- English、日本語、简体中文、한국어 に対応(既定は英語)
- アプリとしてインストール可能(PWA)、ダークテーマ

## スクリーンショット

### runner 詳細とライブログ

![runner 詳細とライブログ](docs/screenshots/runner.png)

### 分析

![分析](docs/screenshots/insights.png)

### 履歴

![履歴](docs/screenshots/history.png)

スクリーンショットはすべて架空のデモデータです。

## はじめかた

runner を動かしているマシンに [Bun](https://bun.sh) 1.5 以降が必要です。

```sh
git clone https://github.com/Occam-LLC/SelfHostedAdmin.git
cd SelfHostedAdmin
bun install
bun run build
bun run start
```

http://localhost:43110 を開きます。

| 環境変数       | 既定値               | 内容                                         |
| -------------- | -------------------- | -------------------------------------------- |
| `PORT`         | `43110`              | 待ち受けポート                               |
| `RUNNERS_ROOT` | ホームディレクトリ   | この直下のディレクトリから runner を探します |
| `DATA_DIR`     | `~/.selfhostedadmin` | 過去のジョブのキャッシュ結果の保存先         |

## 仕組み

| 表示するもの                     | 読み取り元                                   |
| -------------------------------- | -------------------------------------------- |
| runner 名・登録先・バージョン    | `.runner`、`bin/`                            |
| 起動中か停止か、実行中か待機中か | `Runner.Listener` / `Runner.Worker` プロセス |
| ジョブ履歴と結果                 | サービスの `stdout.log`                      |
| 現在のジョブとステップ           | `_diag/Worker_*.log`                         |
| ライブログ                       | `_diag/pages/`                               |
| キャッシュのヒット/ミス          | `_diag/pages/`(ジョブの実行中に記録)         |
| runner のディスク使用量          | 各作業フォルダの `du`(最短10分間隔)          |

runner はログを書く前にシークレットを伏せ字にします。SelfHostedAdmin が runner の認証情報ファイルを読むことはありません。

## ログイン時に自動起動する(macOS)

ビルドしたあと、パスを自分の環境に合わせて `~/Library/LaunchAgents/com.example.selfhostedadmin.plist` に保存します。runner を動かしているのと同じユーザーで設定してください。

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.example.selfhostedadmin</string>
  <key>ProgramArguments</key>
  <array><string>/Users/you/.bun/bin/bun</string><string>run</string><string>src/index.ts</string></array>
  <key>WorkingDirectory</key><string>/Users/you/SelfHostedAdmin/backend</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
</dict>
</plist>
```

読み込みます。

```sh
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.example.selfhostedadmin.plist
```

## ほかの端末から使う

サーバー自体には**認証がなく**、`127.0.0.1` だけで待ち受けます。外から使う場合は、Cloudflare Tunnel と Cloudflare Access のように、認証を行うプロキシの後ろに置いてください。認証なしで公開すると、開ける人は誰でもジョブのログを読めます。アプリとしてのインストールには HTTPS か localhost が必要です。

## 制限

- 動作確認は macOS のみです。Linux ではジョブ履歴をまだ読めません。
- runner の内部ログ形式に依存するため、runner の更新で壊れる可能性があります。
- ログは保存しません。ジョブ終了後は GitHub で確認してください。
- キャッシュの結果が残るのは、SelfHostedAdmin の起動中に実行されたジョブだけです。また、`actions/cache` や公式の `setup-*` と同じ形式でログに出すアクションだけが対象です。
- 順番待ちのジョブは表示できません。
- runner の開始・停止・登録・削除は未実装です。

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
