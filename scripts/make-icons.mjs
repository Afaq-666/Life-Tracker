// Draws the app icons (dark circle with a check mark on neutral grey) into public/.
// Pure Node, no dependencies. Run: node scripts/make-icons.mjs
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'

const BG = [236, 236, 238] // #ececee, matches the app background
const INK = [39, 39, 42] // #27272a
const WHITE = [255, 255, 255]

// Check mark in circle-relative coordinates (-1..1, y down) and its half stroke width.
const CHECK = [
  [-0.42, 0.02],
  [-0.12, 0.32],
  [0.45, -0.3],
]
const STROKE = 0.1

function distToSegment(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax
  const dy = by - ay
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

// circleScale: circle radius as a fraction of half the icon size.
function draw(size, circleScale) {
  const SS = 4 // 4x4 supersampling for smooth edges
  const half = size / 2
  const radius = half * circleScale
  const rgba = Buffer.alloc(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const acc = [0, 0, 0]
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const u = (x + (sx + 0.5) / SS - half) / radius
          const v = (y + (sy + 0.5) / SS - half) / radius
          let c = BG
          if (u * u + v * v <= 1) {
            const onCheck = Math.min(distToSegment(u, v, CHECK[0], CHECK[1]), distToSegment(u, v, CHECK[1], CHECK[2])) <= STROKE
            c = onCheck ? WHITE : INK
          }
          acc[0] += c[0]
          acc[1] += c[1]
          acc[2] += c[2]
        }
      }
      const i = (y * size + x) * 4
      rgba[i] = Math.round(acc[0] / (SS * SS))
      rgba[i + 1] = Math.round(acc[1] / (SS * SS))
      rgba[i + 2] = Math.round(acc[2] / (SS * SS))
      rgba[i + 3] = 255
    }
  }
  return encodePng(size, rgba)
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1))
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0 // no filter
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

mkdirSync('public', { recursive: true })
writeFileSync('public/pwa-192x192.png', draw(192, 0.7))
writeFileSync('public/pwa-512x512.png', draw(512, 0.7))
// Maskable: Android may crop to a circle, so keep the artwork inside the central safe zone.
writeFileSync('public/maskable-icon-512x512.png', draw(512, 0.5))
writeFileSync('public/apple-touch-icon-180x180.png', draw(180, 0.7))

const pts = CHECK.map(([x, y]) => `${(16 + x * 14).toFixed(2)},${(16 + y * 14).toFixed(2)}`).join(' ')
writeFileSync(
  'public/favicon.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14" fill="#27272a"/>` +
    `<polyline points="${pts}" fill="none" stroke="#fff" stroke-width="${(STROKE * 2 * 14).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/></svg>\n`,
)
console.log('Icons written to public/')
