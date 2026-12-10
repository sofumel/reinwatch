import type { TurnStepChunk, TurnStepInput, TurnStepResult } from 'claude-code'
import type { AgentRow } from '../types'
import type { Tracker } from './tracker'

export const STOP_DENY = 'The user stopped this agent from reinwatch.'
export const STOP_REPLY = 'The user stopped this agent. Report what you have so far and do not resume or retry this task unless the user asks.'
// Claude Code's hand-back tool: where it wants an agent's report through it (in auto mode), the call delivers the report
// and ends the agent's run. Its name is not among the tool names the API types list, so it is typed as a plain string.
export const HANDBACK_TOOL: string = 'SubagentHandback'

// The step reinwatch last answered for each stopped agent, by agent id, and whether Claude Code had asked again for it.
export type StopAnswers = Map<string, { turnId: string; index: number; isAskedAgain: boolean }>

// True only for an agent the user stopped. The main conversation (no agentId) and unknown agents are never stopped.
// Reads the row without creating one.
export function isStopped(t: Tracker, agentId: string | undefined): boolean {
  return isStoppedIn(t.agents, agentId)
}

// The same question of any rows, for example the ones the atom holds. No rows (a read that failed) never stop anyone.
export function isStoppedIn(rows: Readonly<Record<string, Pick<AgentRow, 'isStopped'>>> | null | undefined, agentId: string | undefined): boolean {
  if (rows == null || agentId === undefined) return false
  return rows[agentId]?.isStopped === true
}

// The answer to a stopped agent's next model request: no request is made. The reply goes as text, which ends the run
// where an agent's last text is its report. Where Claude Code wants the report through its hand-back tool instead, it
// asks again at the next step of the same turn: that step hands the reply back with the tool. Once: if Claude Code asks
// yet again, the text follows.
export async function* stoppedStep(e: TurnStepInput, answers: StopAnswers): AsyncGenerator<TurnStepChunk, TurnStepResult> {
  const agentId = e.agentId ?? ''
  const last = answers.get(agentId)
  const isAskedAgain = last !== undefined && last.turnId === e.turnId && e.index === last.index + 1
  const handsBack = isAskedAgain && last?.isAskedAgain !== true
  answers.set(agentId, { turnId: e.turnId, index: e.index, isAskedAgain })
  if (!handsBack) {
    yield { kind: 'text', index: 0, text: STOP_REPLY }
    yield { kind: 'stop', stopReason: 'end_turn', usage: null }
    return { turnId: e.turnId, index: e.index, answer: STOP_REPLY, toolUses: [], stopReason: 'end_turn', usage: null }
  }
  const input = { message: STOP_REPLY }
  // The call's id goes to the model API with the rest of the run if the agent is resumed, so it is one the API takes.
  yield { kind: 'tool', index: 0, id: `toolu_${crypto.randomUUID().replace(/-/g, '')}`, name: HANDBACK_TOOL }
  yield { kind: 'input', index: 0, json: JSON.stringify(input) }
  yield { kind: 'stop', stopReason: 'tool_use', usage: null }
  return { turnId: e.turnId, index: e.index, answer: '', toolUses: [{ name: HANDBACK_TOOL, input }], stopReason: 'tool_use', usage: null }
}
