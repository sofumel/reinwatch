# Changelog

All notable changes to `reinwatch` are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.3.0] — 2026-12-10

### Added

- A **5-hour limit** warning: with a Claude subscription, it fires when the 5-hour usage limit would run out before it resets at the pace of the last 15 minutes, while agents of this session take tokens. It names the agent that took the most tokens meanwhile, with that agent's buttons; `mute: limit` silences it.
- The warnings, their dismissals and the Stop records are kept with the conversation: resuming or forking a session brings them back. The agent rows are not kept.

### Changed

- Requires Claude Code 2.1.333 or later.
- Lighter on Claude Code: the main conversation's replies no longer pass through reinwatch at all, a large tool input is fingerprinted from its start, end and length (a 1 MB Write takes about 7 ms instead of 90), and while agents work only the values that changed are written (one write a second instead of four).

### Fixed

- A stopped agent's reply now reaches the main conversation where Claude Code takes an agent's report only through its hand-back tool, as in auto mode. Before, the main conversation was told instead that no report came and to message the agent for it.
- A Stop record names an agent first seen mid-run as its pane row does (from the agent list), not as `agent <id>`.
- A new session in the same Claude Code (after `/clear` or `/resume`) starts from its own records instead of carrying over the last session's rows, warnings and Stop records.
- The status line shows the name once: Claude Code already puts `reinwatch:` before it, so the line no longer reads `reinwatch: reinwatch: 1 warning`.
- While the burst warning is muted, bursts are not tracked, so the warning works again as soon as it is unmuted.
- The `notify` option's description says where notifications show: the terminal's own notifications, or your own Notification hook in the desktop app.

## [1.2.0] — 2026-11-28

### Added

- With a Claude subscription, the turn summary shows how far the 5-hour usage limit moved during the turn (`5h limit 34% → 41% this turn`).

### Changed

- Requires Claude Code 2.1.326 or later.
- reinwatch's tool hooks match only subagents' calls, so the main conversation's tool calls never pass through reinwatch (newer Claude Code versions keep a hooked call from moving to the background).

### Fixed

- Active time counts a tool call from when it starts to run: waiting for your approval no longer counts in the desktop app, and the run after you approve now counts in the terminal.

## [1.1.0] — 2026-11-19

### Added

- The pane lists the warnings you dismissed, under a collapsible **Dismissed warnings** heading, for the session.
- **Details** on the turn summary lists each agent's new tokens and active time.
- A `mute` option silences warning kinds you do not want (for example `burst,run`).
- The pane keeps a record of each Stop: the agent, its tokens and time at that moment, and its last tool.
- With `priceInput` and `priceOutput` set, the pane shows a cost estimate per agent and for the session.
- The pane shows the 30-day peaks (longest active time and most tokens by one agent) next to the limits.

### Changed

- The Repeat warning counts the same call made in a row; a different call from the same agent starts the count over.

### Fixed

- A Stop confirmation still open when its agent ends its turn is dropped, so it does not reappear when that agent runs again.
- Allow resume pressed before the stored rows are read back is no longer undone by the Stop stored before the reload.
- The 30-day totals are read even when the `/reinwatch` command cannot be registered.
- Burst warnings no longer leave a growing list of keys in memory.
- Pressing **Yes, stop** twice before the pane redraws keeps one Stop record, not two.

## [1.0.0] — 2026-11-11

Initial public release: a token and runaway watchdog for the subagents, teammates and workflow agents Claude Code runs. Requires Claude Code 2.1.300 or later, in the terminal or the desktop app's Code tab.

### Watch

- **Status line** — the working agents, their new tokens and the longest active time, plus the open warnings.
- **`/reinwatch` pane** — one row per agent (state, name, new tokens, active time, type, model, turns, where it came from), workflow agents grouped under their run, a token breakdown under **Details**, the open warnings, the latest turn summary and the last 30 days' totals.
- **Band above the prompt** — the open warnings with their buttons, and a summary after each turn.
- New tokens count input, cache writes and output; cache reads are shown only under **Details**. Active time counts only while a model or tool call is open.

### Warn

- **Long run**, **Tokens**, **Repeat** (the same tool call with the same input), **Failures** (tool failures in a row), **Burst** (many agents starting at once) and **Workflow run** warnings, each raised once and dismissable, with limits set in the plugin's options.
- Warnings are raised as notifications; in the desktop app they reach you through your own `Notification` hook (see `docs/notifications.md`).

### Stop

- **Stop** denies an agent's new tool calls and answers its next model call with a reply telling it to report and not resume; it also works for one agent inside a workflow, and it holds across a mod reload. **Allow resume** lifts it.
- **Ask to stop** sends the agent a message asking it to stop at the next safe point.
- Nothing is stopped automatically.

### Privacy

- No network access, shell commands or model calls. Only the 30-day numbers (agents, new tokens, active time per local day) outlive the session.
- Text from agents is shown on one plain line, and key-like text is masked (`redact`, on by default).
