import { createEmptySnapshot } from '../../core/model/defaults'
import { parseSnapshot } from '../../core/model/schemas'
import type { AppSnapshot } from '../../core/model/types'
import { buildDemoSnapshot } from '../fixtures/demoSchedule'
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

export function buildSeed(seed: WorkspaceSeed, timeZone: string): AppSnapshot {
  return seed === 'demo' ? buildDemoSnapshot() : createEmptySnapshot(timeZone)
}

export function encodeSnapshot(snapshot: AppSnapshot): string {
  return JSON.stringify(snapshot, null, 2)
}
