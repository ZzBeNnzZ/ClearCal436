import type { ValidationIssue } from '../model/schemas'
import type { AppSnapshot } from '../model/types'
import type { Result } from './result'

/** A pure domain command: produces the next snapshot or validation issues. Never touches storage. */
export type SnapshotCommand = (current: AppSnapshot) => Result<AppSnapshot, ValidationIssue[]>
