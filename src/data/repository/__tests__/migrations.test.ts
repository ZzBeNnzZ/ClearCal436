import { migrate } from '../migrations'

describe('AT-21 schema migrations', () => {
  it('passes current-version data through unchanged', () => {
    const raw = { schemaVersion: 1, revision: 3 }
    const result = migrate(raw)
    expect(result).toEqual({ ok: true, value: raw })
  })

  it('rejects data from a newer version with a plain-language message', () => {
    const result = migrate({ schemaVersion: 7 })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error[0]?.message).toMatch(/newer version of ClearCal/)
  })

  it('rejects data without a schema version', () => {
    expect(migrate({}).ok).toBe(false)
    expect(migrate('text').ok).toBe(false)
  })
})
