import type { Density } from '../../core/model/types'

export const DENSITY_OPTIONS: readonly { value: Density; label: string; description: string }[] = [
  { value: 'minimal', label: 'Minimal', description: 'Essential information' },
  { value: 'balanced', label: 'Balanced', description: 'Additional context' },
  { value: 'detailed', label: 'Detailed', description: 'All event details' },
]
