import { expect, test } from 'claude-code/testing'
import { isStoppedIn, STOP_DENY, STOP_REPLY } from '../hooks/stop'
import { handBack, mountPane, readAgents, spawn, standIns, start, step, tool, turn, type Mounted } from './helpers'

const stopVia = async (ui: Mounted, id: string): Promise<void> => {
  await ui.press({ key: `${id}/stop` })
  await ui.press({ key: `${id}/confirm` })
}

test("after Stop, the agent's tool calls are denied and never run", async ($, on) => {
  const { seen, clock } = standIns(on)
  await start($)
  await spawn($, 'a1')
  await turn($, 'a1', 'start')
  await clock.advance(2000)
  expect((await tool($, 'a1', 'ls')).deny).toBeUndefined()
  const ui = await mountPane($, 'terminal')
  await stopVia(ui, 'a1')
  const before = seen.toolRuns
  const r = await tool($, 'a1', 'ls')
  expect(r.deny).toBe(STOP_DENY)
  expect(seen.toolRuns).toBe(before)
  await ui.unmount()
})

test('after Stop, the next step makes no model request and answers the stopped reply', async ($, on) => {
  const { seen, clock } = standIns(on)
  await start($)
  await spawn($, 'a1')
  await turn($, 'a1', 'start')
  await clock.advance(2000)
  const ui = await mountPane($, 'terminal')
  await stopVia(ui, 'a1')
  const before = seen.modelCalls
  const row = (await readAgents($))['a1']!
  const counted = { busy: row.busy, activeMs: row.activeMs, tokens: { ...row.tokens } }
  const s = await step($, 'a1')
  expect(s.kinds).toEqual(['text', 'stop'])
  expect(s.result.answer).toBe(STOP_REPLY)
  expect(seen.modelCalls).toBe(before)
  await clock.advance(2000)
  const after = (await readAgents($))['a1']!
  expect({ busy: after.busy, activeMs: after.activeMs, tokens: after.tokens }).toEqual(counted)
  await ui.unmount()
})

// In auto mode Claude Code wants an agent's report through its hand-back tool: after a run that ends with text alone it
// asks again, in the same turn, and in the end tells the main conversation that no report came.
test('asked again in the same turn, a stopped agent hands the stopped reply back with the hand-back tool, once', async ($, on) => {
  const { seen, clock } = standIns(on)
  await start($)
  await spawn($, 'a1')
  await turn($, 'a1', 'start')
  await clock.advance(2000)
  const ui = await mountPane($, 'terminal')
  await stopVia(ui, 'a1')
  const before = seen.modelCalls
  expect((await step($, 'a1', 0)).result).toMatchObject({ answer: STOP_REPLY, toolUses: [], stopReason: 'end_turn' })
  const again = await step($, 'a1', 1)
  expect(again.kinds).toEqual(['tool', 'input', 'stop'])
  expect(again.chunks[0]).toMatchObject({ kind: 'tool', index: 0, name: 'SubagentHandback' })
  // The call's id goes to the model API with the rest of the run if the agent is resumed: it must be one the API takes.
  expect((again.chunks[0] as { id: string }).id).toMatch(/^toolu_[A-Za-z0-9]+$/)
  expect(JSON.parse((again.chunks[1] as { json: string }).json)).toEqual({ message: STOP_REPLY })
  expect(again.result).toMatchObject({ answer: '', toolUses: [{ name: 'SubagentHandback', input: { message: STOP_REPLY } }], stopReason: 'tool_use' })
  // Once: a step after that is answered with text again.
  expect((await step($, 'a1', 2)).result).toMatchObject({ answer: STOP_REPLY, toolUses: [], stopReason: 'end_turn' })
  expect(seen.modelCalls).toBe(before)
  await ui.unmount()
})

test("a stopped agent's step in a new turn, or one that is not the next, is answered with text", async ($, on) => {
  const { clock } = standIns(on)
  await start($)
  await spawn($, 'a1')
  await turn($, 'a1', 'start')
  await clock.advance(2000)
  const ui = await mountPane($, 'terminal')
  await stopVia(ui, 'a1')
  const handedBack = [{ name: 'SubagentHandback', input: { message: STOP_REPLY } }]
  expect((await step($, 'a1', 0, 't-1')).result.toolUses).toEqual([])
  expect((await step($, 'a1', 1, 't-2')).result.toolUses).toEqual([])
  expect((await step($, 'a1', 3, 't-2')).result.toolUses).toEqual([])
  expect((await step($, 'a1', 4, 't-2')).result.toolUses).toEqual(handedBack)
  await ui.unmount()
})

test('a stopped agent may still hand its report back; its other calls stay denied', async ($, on) => {
  const { seen, clock } = standIns(on)
  await start($)
  await spawn($, 'a1')
  await turn($, 'a1', 'start')
  await clock.advance(2000)
  const ui = await mountPane($, 'terminal')
  await stopVia(ui, 'a1')
  const runs = seen.toolRuns
  expect((await handBack($, 'a1', STOP_REPLY)).deny).toBeUndefined()
  expect(seen.toolRuns).toBe(runs + 1)
  expect((await tool($, 'a1', 'ls')).deny).toBe(STOP_DENY)
  expect(seen.toolRuns).toBe(runs + 1)
  await ui.unmount()
})

test('Allow resume lets tools and steps through again', async ($, on) => {
  const { seen, clock } = standIns(on)
  await start($)
  await spawn($, 'a1')
  await turn($, 'a1', 'start')
  await clock.advance(2000)
  const ui = await mountPane($, 'terminal')
  await stopVia(ui, 'a1')
  expect((await tool($, 'a1', 'ls')).deny).toBe(STOP_DENY)
  await ui.press({ key: 'a1/resume' })
  const runs = seen.toolRuns
  expect((await tool($, 'a1', 'ls')).deny).toBeUndefined()
  expect(seen.toolRuns).toBe(runs + 1)
  const calls = seen.modelCalls
  const s = await step($, 'a1')
  expect(s.result.answer).toBe('ok')
  expect(seen.modelCalls).toBe(calls + 1)
  await ui.unmount()
})

test('a tool already running finishes; the row reads stopping, then stopped', { timeoutMs: 30_000 }, async ($, on) => {
  const { clock } = standIns(on)
  await start($)
  await spawn($, 'a1')
  await turn($, 'a1', 'start')
  const running = tool($, 'a1', 'sleep 60000')
  await clock.advance(1000)
  const ui = await mountPane($, 'terminal')
  await stopVia(ui, 'a1')
  expect((await readAgents($))['a1']?.status).toBe('stopping')
  const rowText = async () => (await ui.findAll({ type: 'Text' })).map(t => t.text).filter(t => /^(running|stopping|stopped)\b/.test(t))[0]
  expect(await rowText()).toMatch(/^stopping \(a tool is still running\)/)
  await clock.advance(60_000)
  expect((await running).deny).toBeUndefined()
  await clock.advance(1000)
  expect(await rowText()).toMatch(/^stopped/)
  expect((await readAgents($))['a1']?.status).toBe('stopped')
  await ui.unmount()
})

test('stopping one agent leaves the main conversation and other agents alone', async ($, on) => {
  const { seen, clock } = standIns(on)
  await start($)
  await spawn($, 'a1')
  await spawn($, 'a2')
  await turn($, 'a1', 'start')
  await turn($, 'a2', 'start')
  await clock.advance(2000)
  const ui = await mountPane($, 'terminal')
  await stopVia(ui, 'a1')
  let runs = seen.toolRuns
  expect((await tool($, undefined, 'ls')).deny).toBeUndefined()
  expect((await tool($, 'a2', 'ls')).deny).toBeUndefined()
  expect(seen.toolRuns).toBe(runs + 2)
  const calls = seen.modelCalls
  expect((await step($, undefined)).result.answer).toBe('ok')
  expect((await step($, 'a2')).result.answer).toBe('ok')
  expect(seen.modelCalls).toBe(calls + 2)
  runs = seen.toolRuns
  expect((await tool($, 'a1', 'ls')).deny).toBe(STOP_DENY)
  expect(seen.toolRuns).toBe(runs)
  await ui.unmount()
})

test('one workflow agent can be stopped while the rest of its run goes on', async ($, on) => {
  const { seen, clock } = standIns(on)
  await start($)
  await spawn($, 'w1', { workflow: { runId: 'wf_1' } } as never)
  await spawn($, 'w2', { workflow: { runId: 'wf_1' } } as never)
  await turn($, 'w1', 'start')
  await turn($, 'w2', 'start')
  await clock.advance(2000)
  const ui = await mountPane($, 'terminal')
  await stopVia(ui, 'w1')
  expect((await readAgents($))['w2']?.runId).toBe('wf_1')
  const runs = seen.toolRuns
  expect((await tool($, 'w1', 'ls')).deny).toBe(STOP_DENY)
  expect(seen.toolRuns).toBe(runs)
  expect((await tool($, 'w2', 'ls')).deny).toBeUndefined()
  expect(seen.toolRuns).toBe(runs + 1)
  await ui.unmount()
})

test('isStoppedIn reads a Stop from rows, and nothing from no rows', () => {
  const rows = { a: { isStopped: true }, b: { isStopped: false } }
  expect([isStoppedIn(rows, 'a'), isStoppedIn(rows, 'b'), isStoppedIn(rows, 'c'), isStoppedIn(rows, undefined), isStoppedIn(null, 'a'), isStoppedIn(undefined, 'a')])
    .toEqual([true, false, false, false, false, false])
})
