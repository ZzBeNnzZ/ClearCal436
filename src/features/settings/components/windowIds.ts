/** Stable element ids so an error summary can link to a window's fields. */
export function windowFieldId(idPrefix: string, index: number, field: string): string {
  return `${idPrefix}-window-${String(index)}-${field}`
}

export function addWindowButtonId(idPrefix: string): string {
  return `${idPrefix}-add-window`
}

/** Error-summary entries for validateWindows() output. */
export function windowSummary(idPrefix: string, errors: Record<string, string>): { fieldId: string; message: string }[] {
  return Object.entries(errors).map(([key, message]) => {
    if (key === 'windows') return { fieldId: addWindowButtonId(idPrefix), message }
    const [index = '0', field = 'startTime'] = key.split('.')
    return { fieldId: windowFieldId(idPrefix, Number(index), field), message }
  })
}
