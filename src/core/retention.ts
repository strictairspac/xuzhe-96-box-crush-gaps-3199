import type { Handoff, RetainedRunRef, Snapshot } from './types'

/** 当班工作台最多保留的演算份数。 */
export const RUN_CAPACITY = 60

export function retainedRef(run: Snapshot): RetainedRunRef {
  return { id: run.id, scenario: run.scenario, at: run.at }
}

function timestamp(run: Snapshot) {
  const value = Date.parse(run.at)
  return Number.isFinite(value) ? value : 0
}

export type RetentionResult = { runs: Snapshot[]; dropped: Snapshot[] }

/**
 * 按工作台上限保留演算：已签发的凭证所引用的演算一律钉住，
 * 只从尚未签发的底稿里移出最早的一份，直到不超过上限。
 */
export function applyRetention(runs: Snapshot[], handoffs: Handoff[], capacity = RUN_CAPACITY): RetentionResult {
  const signed = new Set(handoffs.map(handoff => handoff.runId))
  const kept = [...runs]
  const dropped: Snapshot[] = []
  while (kept.length > capacity) {
    let victim = -1
    let victimTime = Infinity
    for (let index = 0; index < kept.length; index += 1) {
      if (signed.has(kept[index].id)) continue
      const time = timestamp(kept[index])
      if (time < victimTime || (time === victimTime && index > victim)) {
        victim = index
        victimTime = time
      }
    }
    if (victim < 0) break
    dropped.push(kept.splice(victim, 1)[0])
  }
  return { runs: kept, dropped }
}

/**
 * 复算后仍留在工作台上的旧底稿（不含本次新演算，也不含已签发凭证）以及被移出的底稿。
 */
export function summarizeRetention(previousRuns: Snapshot[], keptRuns: Snapshot[], dropped: Snapshot[], handoffs: Handoff[], capacity = RUN_CAPACITY) {
  const signed = new Set(handoffs.map(handoff => handoff.runId))
  const keptIds = new Set(keptRuns.map(run => run.id))
  return {
    capacity,
    kept: previousRuns.filter(run => !signed.has(run.id) && keptIds.has(run.id)).map(retainedRef),
    dropped: dropped.map(retainedRef),
  }
}
