import type { FlexibleTask, ISOInstant } from '../model/types'
import { formatMinutes } from '../schedule/taskStatus'
import { localDateOf, localTimeOf, weekdayOf } from '../time/dates'
import { formatMonthDay, formatShortDate, formatTime, formatTimeRange, WEEKDAY_NAMES } from '../time/format'

export interface PlanBlock {
  start: ISOInstant
  end: ISOInstant
}

/** "Monday, Nov 30" */
export function formatPlanDay(instant: ISOInstant, timeZone: string): string {
  const date = localDateOf(instant, timeZone)
  return `${WEEKDAY_NAMES[weekdayOf(date)] ?? ''}, ${formatMonthDay(date)}`
}

/** "Monday, Nov 30, 11:00 AM – 2:00 PM", noting the end day when a block runs past midnight. */
export function formatPlanBlock(block: PlanBlock, timeZone: string): string {
  const startDate = localDateOf(block.start, timeZone)
  const endDate = localDateOf(block.end, timeZone)
  const crosses = endDate !== startDate && localTimeOf(block.end, timeZone) !== '00:00'
  return `${formatPlanDay(block.start, timeZone)}, ${formatTimeRange(block.start, block.end, timeZone)}${crosses ? ` (ends ${formatShortDate(endDate)})` : ''}`
}

/** "Friday, Dec 4, 10:00 AM" */
export function formatDeadline(deadline: ISOInstant, timeZone: string): string {
  return `${formatPlanDay(deadline, timeZone)}, ${formatTime(deadline, timeZone)}`
}

/** "3-hour" or "90-minute" */
function durationAdjective(minutes: number): string {
  return minutes % 60 === 0 ? `${String(minutes / 60)}-hour` : `${String(minutes)}-minute`
}

const minutesOf = (b: PlanBlock) => Math.round((Date.parse(b.end) - Date.parse(b.start)) / 60_000)

export function describePlan(plan: { blocks: PlanBlock[]; relaxed: boolean }, task: FlexibleTask, timeZone: string): string {
  const total = plan.blocks.reduce((sum, b) => sum + minutesOf(b), 0)
  const head = plan.blocks.length === 1
    ? `One ${durationAdjective(total)} block on ${formatPlanBlock(plan.blocks[0] as PlanBlock, timeZone)}.`
    : `${String(plan.blocks.length)} blocks, ${formatMinutes(total)} total: ${plan.blocks.map((b) => formatPlanBlock(b, timeZone)).join('; ')}.`
  const hours = plan.relaxed ? 'Uses time outside your usual hours' : task.preferredWindows ? 'Fits this task’s hours' : 'Fits your usual hours'
  const body = `${head} ${hours}, has no conflicts, and finishes before ${formatDeadline(task.deadline, timeZone)}.`
  return plan.relaxed ? `Outside your usual hours: ${body}` : body
}

export type DiagnosisMessageCode = 'deadline-passed' | 'no-time-before-deadline' | 'no-continuous-slot' | 'insufficient-total-time' | 'windows-too-narrow'

export function describeDiagnosis(
  code: DiagnosisMessageCode,
  ctx: { task: FlexibleTask; availableMinutes: number; requiredMinutes: number },
  timeZone: string,
): string {
  const deadline = formatDeadline(ctx.task.deadline, timeZone)
  switch (code) {
    case 'deadline-passed':
      return 'The deadline has passed.'
    case 'no-time-before-deadline':
      return `There’s no free time before ${deadline}.`
    case 'no-continuous-slot':
      return `There’s no single free stretch of ${formatMinutes(ctx.requiredMinutes)} before ${deadline}. Allow splitting to use shorter blocks.`
    case 'insufficient-total-time':
      return `Only ${formatMinutes(ctx.availableMinutes)} ${ctx.availableMinutes === 60 || ctx.availableMinutes === 1 ? 'is' : 'are'} free before the deadline, but this task needs ${formatMinutes(ctx.requiredMinutes)}.`
    case 'windows-too-narrow':
      return `Nothing fits inside ${ctx.task.preferredWindows ? 'this task’s hours' : 'your usual hours'}, but times outside them are free.`
  }
}
