import { MemoryRepository } from '../MemoryRepository'
import { runRepositoryContract } from './repositoryContract'

runRepositoryContract('MemoryRepository', () => new MemoryRepository({ timeZone: 'America/Chicago', today: () => '2026-11-30' }))
