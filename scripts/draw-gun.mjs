// Desenha public/assets/weapons/trinta-e-doze.svg: malha low-poly da arma projetada com a câmera da mesa.
// Uso: node scripts/draw-gun.mjs public/assets/weapons/trinta-e-doze.svg  (copie o CSS impresso para .gun em style.css)
// Câmera tirada de desk.svg: horizonte y=390 (ponto de fuga das tábuas), borda próxima y=1012, distante y=690.
// Saída em px do mundo 1920x1080.
import { writeFileSync } from 'node:fs'

const out = process.argv[2]
let seed = 77
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
const { sin, cos, hypot, max, min, PI } = Math
const f1 = n => +n.toFixed(1)

// ── câmera: pinhole na altura h, olhando para o horizonte ──
const F = 685, H0 = .5, HZ = 390, CX = 960
const project = ([X, Y, Z]) => [CX + F * X / Z, HZ + F * (H0 - Y) / Z]
const CAM = [0, H0, 0]
const LAMP = [0, .8, .85], CRT = [1.1, .37, 1.3]

// ── vetores ──
const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b) => a.map((v, i) => v + b[i]), mul = (a, s) => a.map(v => v * s)
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), norm = a => mul(a, 1 / (hypot(...a) || 1))
const avg = ps => mul(ps.reduce(add), 1 / ps.length)

// ── modelagem em coordenadas locais: x = cano, y = topo da arma, z = lateral esquerda (fica para cima na mesa) ──
const K = .00064, L2 = ([px, py]) => [(px - 640) * K, (400 - py) * K]
const faces = []
const area2 = p => p.reduce((s, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return s + x * v - u * y }, 0)
const ccw = p => area2(p) > 0 ? p : [...p].reverse()
const inset = (p, b) => p.map((q, i) => {
  const a = p[(i - 1 + p.length) % p.length], c = p[(i + 1) % p.length]
  const n1 = norm([-(q[1] - a[1]), q[0] - a[0]]), n2 = norm([-(c[1] - q[1]), c[0] - q[0]])
  const s = min(b / max(1 + dot(n1, n2), .35), b * 3)
  return add(q, mul(add(n1, n2), s))
})
// extrusão de perfil (x,y) com chanfro nas duas faces
function extrude(profile, hw, b, mat, opts = {}) {
  const p = ccw(profile.map(L2)), q = inset(p, b), n = p.length, out = []
  out.push({ pts: q.map(([x, y]) => [x, y, hw]), n: [0, 0, 1], mat, cap: 'top', ...opts })
  out.push({ pts: [...q].reverse().map(([x, y]) => [x, y, -hw]), n: [0, 0, -1], mat })
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, [dx, dy] = sub(p[j], p[i]), [nx, ny] = norm([dy, -dx])
    out.push({ pts: [[...q[i], hw], [...q[j], hw], [...p[j], hw - b], [...p[i], hw - b]], n: norm([nx, ny, 1]), mat })
    out.push({ pts: [[...p[i], hw - b], [...p[j], hw - b], [...p[j], -hw + b], [...p[i], -hw + b]], n: [nx, ny, 0], mat })
    out.push({ pts: [[...p[i], -hw + b], [...p[j], -hw + b], [...q[j], -hw], [...q[i], -hw]], n: norm([nx, ny, -1]), mat })
  }
  return out
}
// prisma ao longo de x, seção poligonal em (y,z) com chanfro nas pontas
function prism(cy, cz, x0, x1, section, b, mat, capMat = mat) {
  const ring = (s, x) => s.map(([y, z]) => [x, cy + y, cz + z])
  const shrink = section.map(([y, z]) => { const r = hypot(y, z); return mul([y, z], max(r - b, r * .6) / r) })
  const A = ring(shrink, x0), B = ring(section, x0 + b), C = ring(section, x1 - b), D = ring(shrink, x1), out = []
  out.push({ pts: [...A].reverse(), n: [-1, 0, 0], mat: capMat, cap: 'back' })
  out.push({ pts: D, n: [1, 0, 0], mat: capMat, cap: 'front' })
  for (let i = 0; i < section.length; i++) {
    const j = (i + 1) % section.length
    const [ya, za] = section[i], [yb, zb] = section[j], mid = [(ya + yb) / 2, (za + zb) / 2]
    let nr = norm([zb - za, -(yb - ya)]); if (dot(nr, mid) < 0) nr = mul(nr, -1)
    out.push({ pts: [A[i], A[j], B[j], B[i]], n: norm([-1, nr[0], nr[1]]), mat })
    out.push({ pts: [B[i], B[j], C[j], C[i]], n: [0, nr[0], nr[1]], mat })
    out.push({ pts: [C[i], C[j], D[j], D[i]], n: norm([1, nr[0], nr[1]]), mat })
  }
  return out
}
const ngon = (r, n, rot = 0, r2 = r) => Array.from({ length: n }, (_, i) => { const a = rot + i / n * 2 * PI, rr = i % 2 ? r2 : r; return [cos(a) * rr, sin(a) * rr] })
const detail = (face, pts, color) => ((face.details ??= []).push({ pts, color }), face)

// peças: perfis em px de um desenho lateral de referência (cano para a direita), convertidos por L2
const stock = extrude([[189, 367], [327, 352], [368, 342], [418, 329], [440, 330], [442, 420], [423, 438], [394, 460], [372, 490], [207, 548]], .03, .01, 'wood')
const butt = extrude([[168, 374], [190, 366], [208, 549], [180, 554]], .032, .007, 'dark')
// armação vazada: bloco traseiro, alça superior, coluna frontal, alça inferior
const frame = extrude([[432, 270], [470, 258], [505, 236], [530, 236], [530, 512], [518, 500], [512, 446], [440, 440], [428, 420]], .028, .008, 'metal')
const strapTop = extrude([[530, 236], [772, 240], [804, 262], [804, 280], [530, 278]], .026, .007, 'metal')
const post = extrude([[772, 280], [804, 280], [804, 496], [772, 496]], .026, .007, 'metal')
const strapLow = extrude([[530, 494], [804, 494], [782, 522], [545, 526], [530, 512]], .018, .006, 'metal')
const hammer = extrude([[470, 292], [482, 278], [466, 260], [444, 252], [432, 258], [438, 268], [456, 274]], .014, .004, 'metal')
const rsight = extrude([[530, 240], [536, 225], [556, 223], [562, 240]], .012, .003, 'metal')
const fsight = extrude([[1088, 270], [1096, 250], [1114, 248], [1120, 274]], .012, .003, 'metal')
const forend = extrude([[856, 368], [1040, 378], [1050, 394], [1048, 446], [1038, 458], [860, 450], [850, 436], [850, 378]], .025, .008, 'wood')
const [cx0] = L2([536, 0]), [cx1] = L2([766, 0]), cyY = L2([0, 387])[1], RC = 108 * K
const cyl = prism(cyY, 0, cx0, cx1, ngon(RC, 16, 0, RC * .82), .011, 'metal', 'metal')
const [bx0] = L2([786, 0]), [bx1] = L2([1132, 0]), bY = L2([0, 321])[1]
const barrel = prism(bY, 0, bx0, bx1, ngon(.032, 12, 0), .007, 'metal', 'metal')
const [tx0] = L2([740, 0]), [tx1] = L2([1066, 0]), tY = L2([0, 407])[1]
const tube = prism(tY, 0, tx0, tx1, ngon(.015, 8, PI / 8), .004, 'metal', 'dark')

// detalhes: câmaras do tambor, boca do cano, nervuras da telha, veios, parafusos
const cylFront = cyl.find(f => f.cap === 'front'), barFront = barrel.find(f => f.cap === 'front')
for (let i = 0; i < 6; i++) { const a = PI / 6 + i * PI / 3; detail(cylFront, ngon(.015, 6, a).map(([y, z]) => [cx1 + .001, cyY + cos(a) * RC * .58 + y, sin(a) * RC * .58 + z]), 'hole') }
detail(barFront, ngon(.021, 12, 0).map(([y, z]) => [bx1 + .001, bY + y, z]), 'hole')
const fTop = forend.find(f => f.cap === 'top')
for (let i = 0; i < 7; i++) { const [x] = L2([884 + i * 22, 0]), y0 = L2([0, 452])[1], y1 = L2([0, 372 + i * 1.5])[1]; detail(fTop, [[x, y0, .0255], [x + .006, y0, .0255], [x + .006, y1, .0255], [x, y1, .0255]], 'groove') }
const sTop = stock.find(f => f.cap === 'top')
for (let i = 0; i < 9; i++) { const a = L2([200 + rnd() * 120, 380 + rnd() * 140]), l = .08 + rnd() * .14, w = .0015 + rnd() * .002, dy = l * .2; detail(sTop, [[a[0], a[1], .0305], [a[0] + l, a[1] + dy, .0305], [a[0] + l, a[1] + dy + w, .0305], [a[0], a[1] + w, .0305]], rnd() < .5 ? 'grainD' : 'grainL') }
const frTop = frame.find(f => f.cap === 'top')
for (const [px, py] of [[446, 346], [452, 404]]) { const [x, y] = L2([px, py]); detail(frTop, ngon(.006, 6).map(([a, b]) => [x + a, y + b, .0285]), 'screw') }

const parts = [stock, butt, frame, strapTop, post, strapLow, hammer, rsight, fsight, forend, cyl, barrel, tube].flat()

// ── pose na mesa: de lado, levemente rolada para a coronha encostar, girada em diagonal ──
const PHI = 3 * PI / 180, ROLL = 22 * PI / 180, YAW = 24 * PI / 180, X0 = -.045, Z0 = .69
const lean = ([x, y, z]) => { const y1 = y * cos(ROLL) - z * sin(ROLL), z1 = y * sin(ROLL) + z * cos(ROLL); return [x * cos(PHI) - z1 * sin(PHI), y1, z1 * cos(PHI) + x * sin(PHI)] }
let LIFT = 0
const pose = (p, dir = false) => {
  const [Xp, Zd, zr] = lean(p), Hh = zr + (dir ? 0 : LIFT)
  return [(dir ? 0 : X0) + Xp * cos(YAW) + Zd * sin(YAW), Hh, (dir ? 0 : Z0) - Xp * sin(YAW) + Zd * cos(YAW)]
}

LIFT = -min(...parts.flatMap(f => f.pts.map(p => lean(p)[2])))
// ── materiais e luz: luminária quente por cima, CRT verde-petróleo à direita ──
const BASE = { metal: [.095, .118, .122], dark: [.06, .075, .075], wood: [.2, .125, .08] }
const KS = { metal: .42, dark: .2, wood: .06 }
const DETAIL = { hole: [.02, .025, .025], groove: [.13, .07, .035], grainD: [.2, .11, .06], grainL: [.36, .23, .14], screw: [.3, .36, .35] }
const hex = c => '#' + c.map(v => Math.round(max(0, min(1, v)) * 255).toString(16).padStart(2, '0')).join('')
function shade(mat, n, P) {
  const L = norm(sub(LAMP, P)), V = norm(sub(CAM, P)), C = norm(sub(CRT, P))
  const dl = max(0, dot(n, L)), dc = max(0, dot(n, C)), db = max(0, dot(n, norm([0, -.55, -1]))), hv = norm(add(L, V)), sp = Math.pow(max(0, dot(n, hv)), 22) * KS[mat]
  const j = 1 + (rnd() - .5) * .1, b = BASE[mat]
  const amb = [.2, .34, .31], lamp = [1.12, 1.04, .92], crt = [.22, .7, .56]
  return b.map((v, i) => (v * (amb[i] + lamp[i] * dl * 1.45 + crt[i] * dc * .9 + [.75, .5, .3][i] * db * .55) + sp * (mat === 'wood' ? [1, .85, .62] : [.62, .95, .84])[i] + (mat === 'metal' ? sp * .25 * [1, .8, .5][i] : 0)) * j)
}

// ── projeção, visibilidade, ordem de pintura ──
const world = parts.map(f => ({ ...f, W: f.pts.map(p => pose(p)), N: norm(pose(f.n, true)), D: f.details?.map(d => ({ ...d, W: d.pts.map(p => pose(p)) })) }))
const visible = world.filter(f => dot(f.N, sub(CAM, avg(f.W))) > 1e-4)
  .map(f => ({ ...f, dist: hypot(...sub(avg(f.W), CAM)) })).sort((a, b) => b.dist - a.dist)
const path = ps => 'M' + ps.map(p => project(p).map(f1).join(' ')).join('L') + 'Z'
const shadowOf = (P, from) => { const t = P[1] / (from[1] - P[1]); return add(P, mul(sub(P, from), t)) }

let svgFaces = '', ink = ''
for (const f of visible) {
  const c = hex(shade(f.mat, f.N, avg(f.W)))
  ink += `<path d="${path(f.W)}"/>`
  svgFaces += `<path d="${path(f.W)}" fill="${c}" stroke="${c}"/>`
  for (const d of f.D ?? []) svgFaces += `<path d="${path(d.W)}" fill="${hex(DETAIL[d.color].map(v => v * (d.color === 'hole' ? 1 : .6 + .8 * max(0, dot(f.N, norm(sub(LAMP, avg(d.W))))))))}"/>`
}
const cast = world.map(f => path(f.W.map(p => shadowOf(p, LAMP)))).join('')
const foot = world.map(f => path(f.W.map(([x, , z]) => [x, 0, z]))).join('')

// enquadramento
const all = [...visible.flatMap(f => f.W), ...world.flatMap(f => f.W.map(p => shadowOf(p, LAMP)))].map(project)
const pad = 26, bx = Math.floor(min(...all.map(p => p[0])) - pad), by = Math.floor(min(...all.map(p => p[1])) - pad)
const bw = Math.ceil(max(...all.map(p => p[0])) + pad - bx), bh = Math.ceil(max(...all.map(p => p[1])) + pad - by)

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bx} ${by} ${bw} ${bh}">
  <!-- TRINTA E DOZE: arma fictícia do EL SHEREX. Gerada por scripts/draw-gun.mjs; coordenadas em px do mundo 1920x1080. -->
  <defs>
    <filter id="soft" filterUnits="userSpaceOnUse" x="${bx}" y="${by}" width="${bw}" height="${bh}"><feGaussianBlur stdDeviation="9"/></filter>
    <filter id="ao" filterUnits="userSpaceOnUse" x="${bx}" y="${by}" width="${bw}" height="${bh}"><feGaussianBlur stdDeviation="3"/></filter>
    <filter id="grit" filterUnits="userSpaceOnUse" x="${bx}" y="${by}" width="${bw}" height="${bh}" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="4"/>
      <feColorMatrix type="matrix" values=".55 0 0 0 .22  .55 0 0 0 .22  .55 0 0 0 .22  0 0 0 0 1" result="grain"/>
      <feBlend in="grain" in2="SourceGraphic" mode="overlay" result="mix"/>
      <feComposite in="mix" in2="SourceGraphic" operator="in"/>
    </filter>
  </defs>
  <g fill="#000" opacity=".5" filter="url(#soft)">${cast}</g>
  <g fill="#000" opacity=".75" filter="url(#ao)">${foot}</g>
  <g filter="url(#grit)">
    <g fill="#070909" stroke="#070909" stroke-width="3.5" stroke-linejoin="round">${ink}</g>
    <g stroke-width=".8" stroke-linejoin="round">${svgFaces}</g>
  </g>
</svg>
`
writeFileSync(out, svg)
const pct = (v, t) => +(v / t * 100).toFixed(3)
console.log(`${(svg.length / 1024).toFixed(1)} KB · faces ${visible.length}/${world.length}`)
console.log(`.gun{left:${pct(bx, 1920)}%;top:${pct(by, 1080)}%;width:${pct(bw, 1920)}%;aspect-ratio:${bw}/${bh}}`)
