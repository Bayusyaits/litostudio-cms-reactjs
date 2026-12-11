// Code 39: the bars of a receipt number, readable by common scanners. Letters, digits and "-" only.
const PATTERNS: Record<string, string> = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn',
  '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn', A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw',
  E: 'wnnnwwnnn', F: 'nnwnwwnnn', G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn', K: 'wnnnnnnww',
  L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww', O: 'wnnnwnnwn', P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn',
  S: 'nnwnnnwwn', T: 'nnnnwnwwn', U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn',
  Z: 'nwwnwnnnn', '-': 'nwnnnnwnw', '*': 'nwnnwnwnn',
}

/** Black bars as [x, width] in narrow units, with the total width. */
export function code39(text: string): { bars: [number, number][]; width: number } {
  const chars = `*${text.toUpperCase().replace(/[^0-9A-Z-]/g, '')}*`
  const bars: [number, number][] = []
  let x = 0
  for (const char of chars) {
    Array.from(PATTERNS[char]!).forEach((kind, i) => {
      const width = kind === 'w' ? 3 : 1
      if (i % 2 === 0) bars.push([x, width])
      x += width
    })
    x += 1
  }
  return { bars, width: x - 1 }
}
