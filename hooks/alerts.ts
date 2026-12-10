import type { Alert, AlertKind, AgentRow, Settings } from '../types'
import { clean } from './clean'
import { clockTime, formatDuration, formatTokens, label } from './format'
import { activeMs, newTokens, type Tracker } from './tracker'

// The warning rules: plain functions over the tracker. Each warning is raised once per key, and `t.fired` remembers it.

// Returns the alert only the first time its key is seen. The text is one plain line (a tool or run name came from outside);
// the key is kept as it came.
// With `remember: false` the key is neither checked nor recorded: the caller has its own once-only rule (the burst's
// `burstActive`), and a key that is new every time would only pile up in `fired`.
// A muted kind (`s.muted`) is never raised and never remembered.
function raise(t: Tracker, s: Settings, key: string, kind: AlertKind, agentId: string | undefined, at: number, text: string,
  opts: { remember?: boolean } = {}): Alert[] {
  if (s.muted.has(kind)) return []
  if (opts.remember !== false) {
    if (t.fired[key]) return []
    t.fired[key] = true
  }
  const plain = clean(text)
  return [agentId === undefined ? { key, kind, at, text: plain } : { key, kind, agentId, at, text: plain }]
}

function longAlert(t: Tracker, row: AgentRow, s: Settings, now: number): Alert[] {
  const ms = activeMs(row, now)
  if (ms <= s.activeMs) return []
  return raise(t, s, `long:${row.id}`, 'long', row.id, now,
    `"${label(row)}" has worked ${formatDuration(ms)} (limit ${formatDuration(s.activeMs)})`)
}

export function checkAgent(t: Tracker, agentId: string, s: Settings, now: number, lastCall?: { tool: string; count: number }): Alert[] {
  const row = t.agents[agentId]
  if (row === undefined) return []
  const out = longAlert(t, row, s, now)
  const n = newTokens(row.tokens)
  if (n > s.tokenLimit) {
    out.push(...raise(t, s, `tokens:${agentId}`, 'tokens', agentId, now,
      `"${label(row)}" has used ${formatTokens(n)} tokens (limit ${formatTokens(s.tokenLimit)})`))
  }
  if (lastCall !== undefined && lastCall.count >= s.repeatCount) {
    out.push(...raise(t, s, `repeat:${agentId}`, 'repeat', agentId, now,
      `"${label(row)}" made the same ${lastCall.tool} call ${lastCall.count} times in a row`))
  }
  if (row.failStreak >= s.failStreak) {
    out.push(...raise(t, s, `failures:${agentId}`, 'failures', agentId, now,
      `"${label(row)}" had ${row.failStreak} tool failures in a row`))
  }
  return out
}

export function checkSpawn(t: Tracker, runId: string | undefined, s: Settings, now: number): Alert[] {
  const out: Alert[] = []
  // Drop the starts at or before the window's edge; the rest are the starts inside the window. Note that this prunes
  // `t.spawns` in place: the tracker keeps only the starts still inside the window after the call.
  t.spawns = t.spawns.filter(at => at > now - s.burstWindowMs)
  const n = t.spawns.length
  // One warning per continuous burst: it fires when the count reaches the limit, and only a check that finds the
  // count below the limit again ends the burst, so a later one can warn. A muted burst is not followed at all, so the
  // warning is free to fire once it is unmuted.
  if (!s.muted.has('burst')) {
    if (n < s.burstCount) t.burstActive = false
    else if (!t.burstActive) {
      t.burstActive = true
      out.push(...raise(t, s, `burst:${now}`, 'burst', undefined, now, `${n} agents started within ${formatDuration(s.burstWindowMs)}`, { remember: false }))
    }
  }
  if (runId !== undefined) {
    const started = t.runs[runId] ?? 0
    if (started >= s.burstCount) {
      out.push(...raise(t, s, `run:${runId}`, 'run', undefined, now, `Workflow run ${runId} has started ${started} agents`))
    }
  }
  return out
}

// The dismissed keys worth keeping: each once, and only if its alert is still kept or it is the newest summary's key
// (`summary:<at>`, the largest `at`). A key whose alert was trimmed away
// can never match again within one instance, so it is dropped. After a reload `fired` is rebuilt from the alerts read
// back, so a trimmed key can be raised again.
export function pruneDismissed(dismissed: readonly string[], alerts: readonly Alert[]): string[] {
  const summaryAt = (key: string): number | null => {
    const m = /^summary:(\d+)$/.exec(key)
    return m === null ? null : Number(m[1])
  }
  let newest: number | null = null
  for (const key of dismissed) {
    const at = summaryAt(key)
    if (at !== null && (newest === null || at > newest)) newest = at
  }
  const out: string[] = []
  for (const key of dismissed) {
    if (out.includes(key)) continue
    const at = summaryAt(key)
    if (at === null ? alerts.some(a => a.key === key) : at === newest) out.push(key)
  }
  return out
}

// The 5-hour limit's pace: readings of its percent used, each with every agent's new tokens at that moment.
export type LimitSample = { at: number; percent: number; tokens: Record<string, number> }
export type LimitWindow = { resetsAt: number | null; samples: LimitSample[] }

// The pace is read over the last 15 minutes, and only from at least 5 minutes and a 3-point rise, so that one jump is
// not taken for a pace.
const LIMIT_LOOKBACK_MS = 15 * 60_000
const LIMIT_MIN_SPAN_MS = 5 * 60_000
const LIMIT_MIN_RISE = 3

// Adds a reading. Another reset time (more than a minute from the window's), or a reading below the last one, is a new
// window: the readings start over. A window keeps the reset time it was first read with, so its warning keeps one key
// however the reported time wavers. Readings older than the look-back are dropped.
export function noteLimit(w: LimitWindow, t: Tracker, percent: number, resetsAt: number | null, now: number): LimitWindow {
  const last = w.samples.at(-1)
  const isSameReset = resetsAt === null || w.resetsAt === null ? resetsAt === w.resetsAt : Math.abs(resetsAt - w.resetsAt) <= 60_000
  const isNew = !isSameReset || (last !== undefined && percent < last.percent)
  const kept = isNew ? [] : w.samples.filter(x => x.at >= now - LIMIT_LOOKBACK_MS)
  const tokens: Record<string, number> = {}
  for (const row of Object.values(t.agents)) tokens[row.id] = newTokens(row.tokens)
  return { resetsAt: isNew ? resetsAt : w.resetsAt, samples: [...kept, { at: now, percent, tokens }] }
}

// The 5-hour limit, at the pace of the last 15 minutes, runs out before it resets while agents of this session take
// tokens: one warning per window (its reset time), held by the agent that took the most new tokens over those minutes,
// so its row's buttons come with it. The window is shared with other sessions, so it stays quiet while no agent here
// took tokens.
export function checkLimit(t: Tracker, s: Settings, samples: readonly LimitSample[], resetsAt: number | null, now: number): Alert[] {
  if (resetsAt === null) return []
  const recent = samples.filter(x => x.at >= now - LIMIT_LOOKBACK_MS && x.at <= now)
  const first = recent[0]
  const last = recent.at(-1)
  if (first === undefined || last === undefined) return []
  const span = last.at - first.at
  const rise = last.percent - first.percent
  if (span < LIMIT_MIN_SPAN_MS || rise < LIMIT_MIN_RISE || last.percent >= 100) return []
  const runsOutAt = last.at + (100 - last.percent) * span / rise
  if (runsOutAt >= resetsAt) return []
  let top: { id: string; tokens: number } | null = null
  for (const [id, n] of Object.entries(last.tokens)) {
    const took = n - (first.tokens[id] ?? 0)
    if (took > 0 && (top === null || took > top.tokens)) top = { id, tokens: took }
  }
  if (top === null) return []
  const row = t.agents[top.id]
  const name = row === undefined ? `agent ${top.id.slice(0, 8)}` : label(row)
  return raise(t, s, `limit:${resetsAt}`, 'limit', top.id, now,
    `At this pace the 5-hour limit runs out around ${clockTime(runsOutAt)} (resets ${clockTime(resetsAt)}); most tokens: "${name}" (${formatTokens(top.tokens)} in ${formatDuration(span)})`)
}

// The long-running check for every row that is working now; the other kinds are decided at their own events.
export function checkAll(t: Tracker, s: Settings, now: number): Alert[] {
  const out: Alert[] = []
  for (const row of Object.values(t.agents)) {
    if (row.busy > 0) out.push(...longAlert(t, row, s, now))
  }
  return out
}
