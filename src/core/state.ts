import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { readState, writeState, storageKey } from './storage'
import { evaluate } from '../domain/analysis'
import { validateFields } from './validation'
import { applyRetention, RUN_CAPACITY, summarizeRetention } from './retention'
import type { Item, Parameters, Role, Snapshot, State } from './types'

function normalize(state: State): State {
  if (state.runs.length <= RUN_CAPACITY) return state
  const { runs, dropped } = applyRetention(state.runs, state.handoffs)
  if (!dropped.length) return state
  return { ...state, runs, retention: summarizeRetention(state.runs, runs, dropped, state.handoffs) }
}

function initialState(): State {
  const stored = readState()
  if (!stored) return { items: structuredClone(seedRecords), runs: [], handoffs: [], role: 'operator', retention: null }
  const next = normalize(stored)
  if (next !== stored) writeState(next)
  return next
}

export function createWorkspace() {
  let current: State = initialState()
  const observers = new Set<() => void>()

  function publish(next: State) {
    current = next
    for (const refresh of observers) refresh()
  }

  /** 每次写入前先读回最新持久化状态，避免另一页的旧快照覆盖刚签发的凭证。 */
  function commit(next: State) {
    const error = writeState(next)
    if (!error) publish(next)
    return error
  }

  function mutate(change: (latest: State) => State | string) {
    const latest = readState() ?? current
    const result = change(latest)
    return typeof result === 'string' ? result : commit(result)
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', event => {
      if (event.key !== null && event.key !== storageKey) return
      publish(readState() ?? current)
    })
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    sync() {
      const latest = readState()
      if (latest) publish(latest)
    },
    role(role: Role) { return mutate(latest => ({ ...latest, role })) },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      return mutate(latest => {
        if (latest.role !== 'operator') return '当前身份仅可查看原始记录。'
        if (!item.id) return { ...latest, items: [...latest.items, { ...item, id: crypto.randomUUID() }] }
        return { ...latest, items: latest.items.map(existing => existing.id === item.id ? item : existing) }
      })
    },
    remove(id: string) {
      return mutate(latest => {
        if (latest.role !== 'operator') return '当前身份仅可查看原始记录。'
        return { ...latest, items: latest.items.filter(item => item.id !== id) }
      })
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const error = validateFields(controls, parameters)
      if (error) return error
      return mutate(latest => {
        if (latest.role === 'reader') return '访客仅可查看已有结论。'
        const items = latest.items.filter(item => selected.includes(item.id))
        if (!items.length) return '请至少选择一条记录。'
        try {
          const run: Snapshot = {
            id: crypto.randomUUID(),
            at: new Date().toISOString(),
            scenario,
            parameters: { ...parameters },
            inputs: items.map(item => item.name + ' · ' + item.id),
            result: evaluate(items, parameters),
          }
          const added = [run, ...latest.runs]
          const { runs, dropped } = applyRetention(added, latest.handoffs)
          const retention = dropped.length ? summarizeRetention(latest.runs, runs, dropped, latest.handoffs) : null
          return { ...latest, runs, retention }
        } catch {
          return '演算未完成，请检查当前输入和参数。'
        }
      })
    },
    sign(runId: string, note: string) {
      if (!note.trim()) return '请填写交接说明。'
      return mutate(latest => {
        if (latest.role !== 'reviewer') return '请切换到复核员后签发。'
        if (!latest.runs.some(run => run.id === runId)) return '这份演算记录已经不存在。'
        if (latest.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
        const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...latest.handoffs]
        return { ...latest, handoffs }
      })
    },
  }
}

export const workspace = createWorkspace()
