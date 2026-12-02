import { SCHEDULING } from './constants'

/**
 * Session distributions for one task (SPEC §4.2, ADR-041, ADR-044). A plan is a list of session lengths in whole
 * minutes that sum to the need exactly. Start times stay on the 15-minute grid, but lengths are NOT restricted to
 * multiples of 15: any whole-minute length within the task's minimum and maximum may be proposed.
 *
 * Lengths are generated from a small, bounded set of rules, never by enumerating every duration:
 *  - quarter-hour distributions (even and minimum-first), kept first so familiar lengths are preferred;
 *  - the balanced exact division of the need into k sessions (the remainder minutes go to the first sessions);
 *  - maximum-length-first, rebalancing a remainder that would fall below the minimum;
 *  - when free run lengths are known, a distribution that fits those runs chronologically.
 * Session counts k run from the fewest allowed by the maximum upward, a few counts plus any requested extra counts.
 * Whenever any whole-minute distribution exists (`k*min <= need <= k*max` for some k), the balanced division of that k
 * is valid, so an empty result means no distribution exists at all.
 */
export interface SessionRules {
  need: number
  min: number
  max?: number
  allowSplit: boolean
  /** The whole need (before any engine choice) is below the minimum, so one shorter session is allowed. */
  exceptionAllowed: boolean
  /** Session counts to try in addition to the first few, such as the number of days available. */
  extraCounts?: readonly number[]
  /** Minutes each free run can host, in chronological order. Lets a plan fit tight runs exactly. */
  runLengths?: readonly number[]
}

/** Fill the free runs in time order: each takes as much as the maximum and the run allow, never leaving a remainder below the minimum. */
function fitPlan(need: number, min: number, max: number | undefined, runs: readonly number[]): number[] | null {
  const plan: number[] = []
  let remaining = need
  for (const run of runs) {
    if (remaining <= 0) break
    let take = Math.min(remaining, max ?? Infinity, run)
    if (remaining - take > 0 && remaining - take < min) take = remaining - min
    if (take < min) continue
    plan.push(take)
    remaining -= take
  }
  return remaining === 0 ? plan : null
}

export function sessionPlans(rules: SessionRules): number[][] {
  const { need, min, max, allowSplit, exceptionAllowed } = rules
  if (!(need > 0)) return []
  const fitsMax = (length: number) => max === undefined || length <= max
  if (!allowSplit) return fitsMax(need) ? [[need]] : []
  if (need < min) return exceptionAllowed && fitsMax(need) ? [[need]] : []

  const kMin = max === undefined ? 1 : Math.ceil(need / max)
  const kMax = Math.floor(need / min)
  if (kMin > kMax) return []
  const counts: number[] = []
  for (let k = kMin; k <= Math.min(kMax, kMin + SCHEDULING.limits.sessionCounts - 1); k++) counts.push(k)
  for (const k of rules.extraCounts ?? []) if (k >= kMin && k <= kMax && !counts.includes(k)) counts.push(k)
  counts.sort((a, b) => a - b)

  const valid = (plan: number[]) => plan.reduce((a, b) => a + b, 0) === need && plan.every((s) => s >= min && fitsMax(s) && s > 0)
  const units = Math.floor(need / 15)
  const rem = need % 15
  const minUnits = Math.ceil(min / 15)
  const capUnits = max === undefined ? Infinity : Math.floor(max / 15)

  const perCount = counts.map((k) => {
    const plans: number[][] = []
    // Quarter-hour distributions: lengths in 15-minute steps, the last session absorbing the odd minutes.
    if (units >= k) {
      const base = Math.floor(units / k)
      const extra = units % k
      const even = Array.from({ length: k }, (_, i) => (base + (i < extra ? 1 : 0)) * 15)
      even[k - 1] = (even[k - 1] as number) + rem
      plans.push(even)
      if (units >= k * minUnits) {
        const parts = new Array<number>(k).fill(minUnits)
        let spare = units - k * minUnits
        for (let i = 0; i < k && spare > 0; i++) {
          const add = Math.min(spare, capUnits - minUnits)
          if (add > 0) {
            parts[i] = (parts[i] as number) + add
            spare -= add
          }
        }
        if (spare === 0) {
          const front = parts.map((u) => u * 15)
          front[k - 1] = (front[k - 1] as number) + rem
          plans.push(front)
        }
      }
    }
    // Balanced exact division in whole minutes.
    const base = Math.floor(need / k)
    const extra = need % k
    const balanced = Array.from({ length: k }, (_, i) => base + (i < extra ? 1 : 0))
    plans.push(balanced)
    if (extra > 0) plans.push([...balanced].reverse())
    // Maximum-length first; a remainder below the minimum is made up from the preceding sessions.
    if (max !== undefined && k > 1) {
      const full: number[] = []
      let left = need
      while (left > max && full.length < k) {
        full.push(max)
        left -= max
      }
      if (left > 0 && full.length === k - 1) {
        let deficit = Math.max(0, min - left)
        for (let i = full.length - 1; i >= 0 && deficit > 0; i--) {
          const give = Math.min(deficit, (full[i] as number) - min)
          full[i] = (full[i] as number) - give
          deficit -= give
          left += give
        }
        if (deficit === 0) plans.push([...full, left])
      }
    }
    return plans.filter(valid)
  })

  const found: number[][] = []
  const seen = new Set<string>()
  const add = (plan: number[] | null) => {
    if (!plan || !valid(plan)) return
    const key = plan.join('+')
    if (seen.has(key)) return
    seen.add(key)
    found.push(plan)
  }
  if (rules.runLengths && rules.runLengths.length > 0) add(fitPlan(need, min, max, rules.runLengths))
  // Interleave by rank so every session count keeps its preferred distributions when the cap cuts the list.
  for (let round = 0; found.length < SCHEDULING.limits.distributionsPerTask * 4; round++) {
    let any = false
    for (const plans of perCount) {
      const plan = plans[round]
      if (plan) {
        any = true
        add(plan)
      }
    }
    if (!any) break
  }
  return found.slice(0, SCHEDULING.limits.distributionsPerTask)
}

/** Minute-exact test of whether any session count could satisfy `k*min <= need <= k*max`. */
export function minuteExactDistributionExists(need: number, min: number, max: number | undefined): boolean {
  const kMin = max === undefined ? 1 : Math.ceil(need / max)
  return kMin <= Math.floor(need / min)
}
