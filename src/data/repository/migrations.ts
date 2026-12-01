import type { ValidationIssue } from '../../core/model/schemas'
import { SCHEMA_VERSION } from '../../core/model/types'
import { err, ok, type Result } from '../../core/services/result'

type Migration = (raw: Record<string, unknown>) => Record<string, unknown>

/** MIGRATIONS[n] upgrades schema n to n + 1. Empty until schema v2 exists. */
const MIGRATIONS: Record<number, Migration> = {}

export function migrate(raw: unknown): Result<unknown, ValidationIssue[]> {
  if (typeof raw !== 'object' || raw === null || !('schemaVersion' in raw) || typeof raw.schemaVersion !== 'number') {
    return err([{ path: 'schemaVersion', message: 'Saved data has no schema version' }])
  }
  if (raw.schemaVersion > SCHEMA_VERSION) {
    return err([{ path: 'schemaVersion', message: `Saved data comes from a newer version of ClearCal (schema ${String(raw.schemaVersion)})` }])
  }
  let current = raw as Record<string, unknown> & { schemaVersion: number }
  while (current.schemaVersion < SCHEMA_VERSION) {
    const step = MIGRATIONS[current.schemaVersion]
    if (!step) return err([{ path: 'schemaVersion', message: `No migration from schema ${String(current.schemaVersion)}` }])
    current = { ...step(current), schemaVersion: current.schemaVersion + 1 }
  }
  return ok(current)
}
