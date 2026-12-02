import { contrastRatio, parseColor, readableTextColor } from '../contrast'

describe('AT-28 contrast utilities', () => {
  it('computes the WCAG ratio between black and white', () => {
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 1)
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1)
  })

  it('parses #RGB, #RRGGBB and rgb() colors', () => {
    expect(parseColor('#fff')).toEqual({ r: 255, g: 255, b: 255 })
    expect(parseColor('#087F5B')).toEqual({ r: 8, g: 127, b: 91 })
    expect(parseColor('rgb(8, 127, 91)')).toEqual({ r: 8, g: 127, b: 91 })
  })

  it('rejects invalid colors', () => {
    expect(parseColor('#GGG')).toBeNull()
    expect(parseColor('rgb(300, 0, 0)')).toBeNull()
    expect(parseColor('purple')).toBeNull()
  })

  it('chooses the more readable text color for a background', () => {
    expect(readableTextColor('#087F5B')).toBe('#FFFFFF')
    expect(readableTextColor('#F6F7FB')).toBe('#000000')
  })

  it('throws on an invalid color passed to contrastRatio', () => {
    expect(() => contrastRatio('nope', '#FFFFFF')).toThrow(/Invalid color/)
  })
})
