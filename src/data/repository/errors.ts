import type { ValidationIssue } from '../../core/model/schemas'

export type RepositoryErrorCode = 'conflict' | 'corrupt' | 'invalid' | 'unavailable' | 'quota' | 'empty'

export class RepositoryError extends Error {
  readonly code: RepositoryErrorCode
  constructor(code: RepositoryErrorCode, message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = new.target.name
    this.code = code
  }
}

/** Another tab or session saved a newer revision first. */
export class RevisionConflictError extends RepositoryError {
  readonly expectedRevision: number
  readonly actualRevision: number
  constructor(expectedRevision: number, actualRevision: number) {
    super('conflict', 'Your calendar was changed in another tab or window. Reload to see the latest version.')
    this.expectedRevision = expectedRevision
    this.actualRevision = actualRevision
  }
}

/** Saved or imported data could not be read. `raw` keeps the original text so the user can download it. */
export class CorruptSnapshotError extends RepositoryError {
  readonly raw: string
  readonly issues: ValidationIssue[]
  constructor(raw: string, issues: ValidationIssue[], options?: ErrorOptions) {
    super('corrupt', 'Saved calendar data could not be read.', options)
    this.raw = raw
    this.issues = issues
  }
}

/** A snapshot about to be written failed validation. Nothing was saved. */
export class InvalidSnapshotError extends RepositoryError {
  readonly issues: ValidationIssue[]
  constructor(issues: ValidationIssue[]) {
    super('invalid', 'This change would make your calendar data invalid, so it was not saved.')
    this.issues = issues
  }
}

export class StorageUnavailableError extends RepositoryError {
  constructor(options?: ErrorOptions) {
    super('unavailable', 'This browser is blocking storage, so ClearCal cannot save your calendar.', options)
  }
}

export class QuotaExceededError extends RepositoryError {
  constructor(options?: ErrorOptions) {
    super('quota', 'Browser storage is full, so this change was not saved. Export a backup or remove old items.', options)
  }
}
