import { createEmptySnapshot } from '../../core/model/defaults'
import { parseSnapshot } from '../../core/model/schemas'
import type { AppSnapshot, LocalDate } from '../../core/model/types'
import { localDateOf } from '../../core/time/dates'
import { buildDemoSnapshot, demoAnchorFor } from '../fixtures/demoSchedule'
import { buildExampleSnapshot } from '../fixtures/exampleData'
import type { WorkspaceSeed } from './CalendarRepository'
import { CorruptSnapshotError, InvalidSnapshotError } from './errors'
import { migrate } from './migrations'

/** Parse stored or imported JSON into a validated snapshot. Throws CorruptSnapshotError. */
export function decodeSnapshot(raw: string): AppSnapshot {
  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch (cause) {
    throw new CorruptSnapshotError(raw, [{ path: '', message: 'Not valid JSON' }], { cause })
  }
  const migrated = migrate(json)
  if (!migrated.ok) throw new CorruptSnapshotError(raw, migrated.error)
  const parsed = parseSnapshot(migrated.value)
  if (!parsed.ok) throw new CorruptSnapshotError(raw, parsed.error)
  return parsed.value
}

/** Validate a snapshot before it is written. Throws InvalidSnapshotError. */
export function validateForWrite(next: AppSnapshot): AppSnapshot {
  const parsed = parseSnapshot(next)
  if (!parsed.ok) throw new InvalidSnapshotError(parsed.error)
  return parsed.value
}

export function buildSeed(seed: WorkspaceSeed, timeZone: string, today: () => LocalDate): AppSnapshot {
  if (seed === 'demo') return buildDemoSnapshot(demoAnchorFor(today()))
  if (seed === 'example') return buildExampleSnapshot(today(), timeZone)
  return createEmptySnapshot(timeZone)
}

export function systemToday(timeZone: string): () => LocalDate {
  return () => localDateOf(new Date().toISOString(), timeZone)
}

export function encodeSnapshot(snapshot: AppSnapshot): string {
  return JSON.stringify(snapshot, null, 2)
}
