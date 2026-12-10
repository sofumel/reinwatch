<a id="reinwatch"></a>
<h1 align="center"><img src=".github/logo.png" alt="reinwatch" width="520"></h1>

<p align="center">
  <a href="https://github.com/sofumel/reinwatch/actions/workflows/ci.yml"><img src="https://github.com/sofumel/reinwatch/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/sofumel/reinwatch/stargazers"><img src="https://img.shields.io/github/stars/sofumel/reinwatch?style=flat" alt="Stars"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/sofumel/reinwatch" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/Claude%20Code-mod-D97757" alt="Claude Code mod">
  <img src="https://img.shields.io/badge/Claude%20Code-2.1.333%2B-555" alt="Requires Claude Code 2.1.333+">
  <img src="https://img.shields.io/badge/TypeScript-hooks%20module-3178C6" alt="TypeScript hooks module">
</p>

<p align="center"><em>A token and runaway watchdog for the subagents, teammates and workflow agents Claude Code runs: per-agent tokens, warnings, notifications and history, with a way to stop one.</em></p>

<p align="center">
  <a href="#reinwatch">🇺🇸 English</a> · <a href="#japanese">🇯🇵 日本語</a><br>
  <a href="CONTRIBUTING.md">Contributing</a> · <a href="LICENSE">License (MIT)</a>
</p>

## Why

Claude Code's background tasks view lists tasks with elapsed time, opens their transcripts and stops them. reinwatch adds:

- Per-agent new-token counts (split under **Details**) and active time that counts model and tool work only.
- Warnings when an agent runs away or looks stuck, raised as notifications, plus a summary after each turn and 30-day totals.
- **Stop**, also for one agent inside a workflow, and **Ask to stop**. Nothing is stopped automatically.

## What you see

- **Status line:** `reinwatch: agents 2 running · 310k tok · 26m active`, with `· 1 warning` when one is open (`reinwatch: 1 warning` when no agent works).
- **`/reinwatch` pane:** one row per agent (state, name, tokens, active time, type, model, turns) with its buttons, the open warnings, the latest summary and `Last 30 days: 12 agents · 1.1M tok · 3h active` and `Peaks: 26m active · 2.1M tok per agent (limits 30m · 1M)` to help you tune the limits. Warnings you dismiss stay listed under **Dismissed warnings** for the session. The summary's **Details** button lists each agent's share. Each Stop is kept under **Stopped** with the agent's tokens, time and last tool.
- **Band above the prompt:** the open warnings with their buttons, and after each turn `3 agents · 420k tok · 14m active combined · longest: "Explore the repo" 9m active`, and with a Claude subscription `· 5h limit 34% → 41% this turn` when the 5-hour usage limit moved during the turn (other sessions' use included). Its **Details** button lists each agent's share.

## Warnings and settings

| Warning | Fires when | Setting | Default |
|---|---|---|---|
| Long run | one agent has worked longer than the limit | `activeMinutes` | 30 |
| Tokens | one agent has taken in more new tokens than the limit | `tokenMillions` | 1 |
| Repeat | one agent makes the same tool call with the same input this many times in a row | `repeatCount` | 5 |
| Failures | one agent has this many tool failures in a row | `failStreak` | 5 |
| Burst | this many agents start within the window | `burstCount`, `burstMinutes` | 10 in 2 minutes |
| Workflow run | one workflow run starts this many agents | `burstCount` | 10 |
| 5-hour limit | with a Claude subscription, the 5-hour usage limit would run out before it resets at the pace of the last 15 minutes, while agents here take tokens; it names the agent that took the most | — | on |

Also `notify` (true), `openPaneOnWarning` (false), `redact` (true: mask key-like text in descriptions) and `mute` ("" — a comma-separated list of warning kinds to silence, e.g. `burst,run`). Set them in the plugin's options; minutes and millions may be fractional (`0.5`).
Set `priceInput` and `priceOutput` (per million tokens) to see a cost estimate on each row and for the session; `currency` sets the symbol (default `$`). Cache writes count 1.25× input, cache reads 0.1×.

Token counts are new tokens: input, cache writes and output. Cache reads are left out of the counts and the token warning and shown only under **Details**. In the terminal, warnings also reach the terminal's own notifications; in the desktop app they show only through your own `Notification` hook: see [docs/notifications.md](docs/notifications.md).

## Install

```
/plugin install reinwatch --marketplace sofumel/reinwatch
```

Requires Claude Code 2.1.333 or later, in the terminal or the desktop app's Code tab.

## Stopping and privacy

- **Stop** denies the agent's new tool calls and answers its next model call with a reply telling it to report and not resume. A running tool finishes first (the row reads `stopping (a tool is still running)`), **Allow resume** lifts the stop, and stopping one agent does not stop its workflow.
- No network access, shell commands or model calls. Beyond the session, reinwatch keeps the 30-day store (per local day: agents, new tokens, active milliseconds and the per-agent peaks), and the conversation keeps its warnings and Stop records, as the pane shows them; prompts, outputs and tool inputs are never kept, and a tool input becomes only an in-memory hash to spot repeats.
- `redact` replaces key-like text with `[redacted]` by its look alone: a guard against accidents, not a guarantee.

## Limitations

- **View** works only in the terminal. **View** and **Ask to stop** need the agent in Claude Code's agent list, which workflow agents are not in.
- After a mod reload, a row can read "running" until the agent list (checked every 10 seconds) reports it done (workflow rows: until the session ends), and work since the last summary is missing from the 30-day totals.
- Resuming or forking a session brings back the warnings, their dismissals and the Stop records, not the agent rows.

## Contributing

Setup, tests and the engine's rules are in [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT. See [LICENSE](LICENSE).

---

<a id="japanese"></a>
<details>
<summary><b>日本語</b></summary>

### なぜ使うのか

Claude Code のバックグラウンドタスク画面では、タスクの一覧と経過時間の確認、記録の表示、停止ができます。reinwatch はそこに次を加えます。

- エージェントごとの新規トークン数（内訳は **Details**）と、モデルとツールが動いていた時間だけを数える実稼働時間。
- エージェントの暴走や行き詰まりを知らせる警告（通知でも届きます）、ターンごとのまとめ、30 日分の合計。
- **Stop**（ワークフロー内の 1 体にも使えます）と **Ask to stop**。自動で止めることはありません。

### 表示されるもの

- **ステータス行:** `reinwatch: agents 2 running · 310k tok · 26m active`。警告があると `· 1 warning` が付き、動いているエージェントがいなければ `reinwatch: 1 warning` になります。
- **`/reinwatch` の一覧:** エージェントごとの行（状態・名前・トークン・実稼働時間・種類・モデル・ターン数）とボタン、開いている警告、最新のまとめ、`Last 30 days: 12 agents · 1.1M tok · 3h active`、しきい値の調整の目安として `Peaks: 26m active · 2.1M tok per agent (limits 30m · 1M)` も出ます。消した警告は、そのセッションの間は **Dismissed warnings** の下に残ります。まとめの **Details** を押すと、エージェントごとの内訳が出ます。Stop の記録は **Stopped** の下に残ります（トークン・時間・最後のツール）。
- **入力欄の上の帯:** 開いている警告とボタン。ターンの終わりには `3 agents · 420k tok · 14m active combined · longest: "Explore the repo" 9m active`。Claude のサブスクリプションでは、ターン中に 5 時間の利用枠が動いたとき `· 5h limit 34% → 41% this turn` が付きます（同時に動かしている他のセッションの分も含みます）。**Details** を押すと、エージェントごとの内訳が出ます。

### 警告と設定

| 警告 | 出る条件 | 設定 | 既定値 |
|---|---|---|---|
| Long run | 1 体の実稼働時間が上限を超えた | `activeMinutes` | 30 |
| Tokens | 1 体の新規トークンが上限を超えた | `tokenMillions` | 1 |
| Repeat | 1 体が同じ入力で同じツールをこの回数続けて呼んだ | `repeatCount` | 5 |
| Failures | 1 体のツールの失敗がこの回数続いた | `failStreak` | 5 |
| Burst | 期間内にこの数のエージェントが起動した | `burstCount`, `burstMinutes` | 2 分で 10 |
| Workflow run | 1 回のワークフロー実行がこの数のエージェントを起動した | `burstCount` | 10 |
| 5-hour limit | Claude のサブスクリプションで、直近 15 分のペースだと 5 時間の利用枠がリセット前に尽き、このセッションのエージェントがトークンを使っている（一番使ったエージェントを示します） | — | オン |

ほかに `notify`（true）、`openPaneOnWarning`（false）、`redact`（true: 説明文のキーらしい文字列を伏せる）、`mute`（"" — 出さない警告の種類をコンマ区切りで。例: `burst,run`）があります。設定はプラグインのオプションで変えられ、分と百万の値には小数（`0.5`）も使えます。
`priceInput` と `priceOutput`（100 万トークンあたり）を設定すると、各行とセッション全体に費用の目安が出ます（通貨記号は `currency`、既定は `$`）（キャッシュ書き込みは入力の 1.25 倍、読み込みは 0.1 倍で計算）。

トークン数は新規トークン（入力・キャッシュ書き込み・出力）です。キャッシュ読み込みは数にもトークン警告にも含めず、**Details** にだけ表示します。ターミナルでは警告がターミナル自身の通知にも届きます。デスクトップアプリでは、自分で設定した `Notification` フックを通したときだけ表示されます（[docs/notifications.md](docs/notifications.md) を参照）。

### インストール

```
/plugin install reinwatch --marketplace sofumel/reinwatch
```

Claude Code 2.1.333 以降が必要です（ターミナル、またはデスクトップアプリの Code タブ）。

### 停止とプライバシー

- **Stop** は、エージェントの新しいツール呼び出しを拒否し、次のモデル呼び出しには途中経過を報告して再開しないよう伝える返答を返します。実行中のツールは最後まで動き（行は `stopping (a tool is still running)` と表示）、**Allow resume** で停止を解除できます。1 体を止めても、そのワークフローは止まりません。
- ネットワーク、シェルコマンド、モデル呼び出しは使いません。セッションをまたいで残るのは、30 日分の記録（現地の日ごとの、エージェント数・新規トークン数・実稼働ミリ秒・1 体あたりの最大値）と、会話と一緒に保存される警告と Stop の記録（ペインに出るとおりの内容）だけです。プロンプト、出力、ツールの入力は保存せず、ツールの入力は繰り返しを見つけるためのメモリ上のハッシュにするだけです。
- `redact` は、見た目だけを手がかりにキーらしい文字列を `[redacted]` に置き換えます。うっかり漏れるのを防ぐためのもので、保証ではありません。

### 制限事項

- **View** はターミナルでだけ使えます。**View** と **Ask to stop** は、エージェントが Claude Code のエージェント一覧に載っている必要があり、ワークフローのエージェントは載りません。
- mod を読み直したあと、行が「running」のままになることがあります。エージェント一覧（10 秒ごとに確認）が終了を伝えるまで続き、ワークフローの行はセッションが終わるまで続きます。直前のまとめ以降の作業は 30 日分の合計に入りません。
- セッションを再開・分岐すると、警告（**Dismissed warnings** に移したものも）と Stop の記録は戻りますが、エージェントの行は戻りません。

### 貢献

環境の準備、テスト、エンジンの決まりは [CONTRIBUTING.md](CONTRIBUTING.md) にあります（英語）。

### ライセンス

MIT。[LICENSE](LICENSE) を参照してください。

</details>
