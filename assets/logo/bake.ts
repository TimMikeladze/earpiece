// bun run logo
// Writes earpiece.svg (animated header with the wordmark) and mark.svg (still square mark).
import { writeFileSync } from 'node:fs'

// Each character is one square in the sprite. `#` is the outline and switches color in dark mode.
const palette: Record<string, string> = {
  '#': '#20294b',
  w: '#ffffff', s: '#d3d9f2', h: '#eef1ff', g: '#9aa6cf',
  k: '#3d4a78',
  m: '#86f5e0', t: '#13c4b1', b: '#147ca0', d: '#7381ad',
  '*': '#9061e8', p: '#ff96ad',
}

// Side view of the earbud, speaker facing right.
const bud = [
  '   ####   ',
  '  #hwww## ',
  ' #hwwwwws#',
  ' #wwwwwkk#',
  ' #wwwwwkk#',
  ' #swwwws# ',
  '  #swww#  ',
  '   #sww#  ',
  '   #sww#  ',
  '   #sww#  ',
  '   #sww#  ',
  '   #gww#  ',
  '   #ggg#  ',
  '    ###   ',
]

const fps = 10
const frames = 20
const width = 24, height = 18
const top = 3, left = 1
// The waves start at the speaker grille.
const cx = left + 8.5, cy = top + 3.5
const waves = 3
const reach = 10

function draw(i: number) {
  const grid = Array.from({ length: height }, () => Array<string>(width).fill(' '))

  for (let k = 0; k < waves; k++) {
    const r = 2 + ((i / frames + k / waves) % 1) * reach
    const color = r < 5 ? 'm' : r < 8 ? 't' : r < 11 ? 'b' : 'd'
    // Arcs open to the right. Their height grows with the radius, like a speaker icon.
    for (let y = 0; y < height; y++) {
      const dy = y + 0.5 - cy
      if (Math.abs(dy) > r * 0.6) continue
      const x = Math.floor(cx + Math.sqrt(r * r - dy * dy))
      if (x < width) grid[y][x] = color
    }
  }

  // A sparkle above the waves and a pink one below, out of phase.
  function sparkle(x: number, y: number, color: string, phase: number) {
    const t = (i + phase) % frames
    if (t < 14) grid[y][x] = color
    if (t < 5) grid[y][x - 1] = grid[y][x + 1] = grid[y - 1][x] = grid[y + 1][x] = color
  }
  sparkle(21, 2, '*', 0)
  sparkle(16, 15, 'p', 10)

  // Nudge the earbud up for a few frames so it looks like it's talking.
  const lift = i % 10 < 2 ? 1 : 0
  bud.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] !== ' ' && y + top - lift >= 0) grid[y + top - lift][x + left] = row[x]
    }
  })
  return grid
}

function sprite(i: number) {
  const paths = new Map<string, string>()
  draw(i).forEach((row, y) => {
    for (const run of row.join('').matchAll(/(\S)\1*/g)) {
      const key = run[1], w = run[0].length
      paths.set(key, (paths.get(key) ?? '') + `M${run.index} ${y}h${w}v1h-${w}z`)
    }
  })
  return [...paths]
    .map(([key, d]) => key === '#' ? `<path class="line" d="${d}"/>` : `<path fill="${palette[key]}" d="${d}"/>`)
    .join('')
}

// Pixel lettering keeps the wordmark independent of the viewer's fonts. Rows 7 and 8 are descenders.
const letters: Record<string, string[]> = {
  E: ['######', '##    ', '##    ', '##### ', '##    ', '##    ', '######'],
  a: ['      ', '      ', ' #### ', '    ##', ' #####', '##  ##', ' #####'],
  r: ['     ', '     ', '## ##', '#### ', '##   ', '##   ', '##   '],
  p: ['      ', '      ', '##### ', '##  ##', '##  ##', '##  ##', '##### ', '##    ', '##    '],
  i: ['##', '  ', '##', '##', '##', '##', '##'],
  e: ['      ', '      ', ' #### ', '##  ##', '######', '##    ', ' #####'],
  c: ['     ', '     ', ' ####', '##   ', '##   ', '##   ', ' ####'],
}

function wordmark(text: string) {
  let x = 0, d = ''
  for (const char of text) {
    const glyph = letters[char]
    glyph.forEach((line, y) => {
      for (const run of line.matchAll(/#+/g)) {
        const w = run[0].length
        d += `M${x + run.index} ${y}h${w}v1h-${w}z`
      }
    })
    x += glyph[0].length + 1
  }
  return { d, width: x - 1 }
}

const style = `.line{fill:${palette['#']}}
.ink{fill:#192542}
@media (prefers-color-scheme:dark){.line{fill:#0b1022}.ink{fill:#eff4ff}}`

const mark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="200" height="150" role="img" aria-label="Earpiece">
<title>Earpiece</title>
<style>
${style}
</style>
${sprite(0)}
</svg>
`
writeFileSync(import.meta.dir + '/mark.svg', mark)

const scale = 9
const word = wordmark('Earpiece')
const textX = width * scale + 12
const svgWidth = textX + word.width * scale + 9
const cells = Array.from({ length: frames }, (_, i) =>
  `<g class="frame" style="animation-delay:${(i - frames) / fps}s">${sprite(i)}</g>`)
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgWidth} 180" width="${svgWidth}" height="180" role="img" aria-label="Earpiece">
<title>Earpiece</title>
<style>
${style}
.frame{opacity:0}
.frame:first-child{opacity:1}
@keyframes talk{0%{opacity:1}${100 / frames}%,100%{opacity:0}}
@media (prefers-reduced-motion:no-preference){.frame{animation:talk ${frames / fps}s steps(1,end) infinite}}
</style>
<g transform="translate(0 9) scale(${scale})">
${cells.join('\n')}
</g>
<path class="ink" transform="translate(${textX} 58) scale(${scale})" d="${word.d}"/>
</svg>
`
writeFileSync(import.meta.dir + '/earpiece.svg', svg)

// Print the frames so the art can be checked without a browser: bun run logo --print
if (process.argv.includes('--print')) {
  for (let i = 0; i < frames; i += 5) console.log(draw(i).map(row => row.join('')).join('\n') + '\n' + '-'.repeat(width))
}
