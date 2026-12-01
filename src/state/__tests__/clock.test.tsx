import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { ClockProvider } from '../clock'
import { useNow, useTodayIn } from '../hooks'

const fixed = () => new Date('2026-12-02T15:00:00.000Z')

describe('clock', () => {
  it('provides the injected time and the local date in a zone', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <ClockProvider now={fixed}>{children}</ClockProvider>
    const { result } = renderHook(() => ({ now: useNow(), today: useTodayIn('America/Chicago') }), { wrapper })
    expect(result.current.now.toISOString()).toBe('2026-12-02T15:00:00.000Z')
    expect(result.current.today).toBe('2026-12-02')
  })
})
