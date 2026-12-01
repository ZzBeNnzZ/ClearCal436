import type { AppSnapshot, LocalDate } from '../../core/model/types'
import type { CalendarRepository } from './CalendarRepository'
import { LocalStorageRepository } from './LocalStorageRepository'
import { MemoryRepository } from './MemoryRepository'

export type RepositoryConfig = { kind: 'local' } | { kind: 'memory'; initial?: AppSnapshot }

/** The only place an adapter is chosen (SPEC §8.2). Add `{ kind: 'supabase' }` here if approved later. */
export function createRepository(config: RepositoryConfig, deps: { timeZone: string; storage?: () => Storage; today?: () => LocalDate }): CalendarRepository {
  switch (config.kind) {
    case 'local':
      return new LocalStorageRepository({
        timeZone: deps.timeZone,
        storage: deps.storage ?? (() => window.localStorage),
        ...(deps.today ? { today: deps.today } : {}),
      })
    case 'memory':
      return new MemoryRepository({ timeZone: deps.timeZone, ...(config.initial ? { initial: config.initial } : {}), ...(deps.today ? { today: deps.today } : {}) })
  }
}
