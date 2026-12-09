export interface Segment {
  text: string
  match: boolean
}

/**
 * Split `name` into a highlighted prefix and the rest, mirroring the API's
 * matching: a search word matches when it starts the name. The longest
 * matching word wins. Pure string comparison, so input is never treated as
 * a pattern.
 */
export function highlightPrefix(name: string, tokens: string[]): Segment[] {
  const lower = name.toLowerCase()
  const length = Math.max(0, ...tokens.filter((t) => lower.startsWith(t)).map((t) => t.length))
  if (length === 0) return [{ text: name, match: false }]
  const segments = [{ text: name.slice(0, length), match: true }]
  if (length < name.length) segments.push({ text: name.slice(length), match: false })
  return segments
}
