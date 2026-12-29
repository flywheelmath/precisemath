import { inDomain } from '../core/parser'
import type {
  DataPoint,
  DomainClamp,
  InequalityOp,
  TracePoint,
  Viewport,
} from '../core/types'

export interface RenderableExplicit {
  kind: 'explicit'
  id: string
  color: string
  fn: (x: number) => number
  inequality: InequalityOp | null
  domain: DomainClamp | null
}

export interface RenderableImplicitLinear {
  kind: 'implicit_linear'
  id: string
  color: string
  a: number
  b: number
  c: number
  inequality: InequalityOp | null
  domain: DomainClamp | null
}

export interface RenderableScatter {
  kind: 'scatter'
  id: string
  color: string
  points: DataPoint[]
}

export type RenderableItem =
  | RenderableExplicit
  | RenderableImplicitLinear
  | RenderableScatter

export interface KeyPoint {
  x: number
  y: number
  kind: 'x-intercept' | 'y-intercept' | 'intersection'
}

/**
 * Formats coordinates to at most 3 decimal places, stripping trailing zeros.
 * e.g. 2.500 -> "2.5", 3.000 -> "3", -0.000 -> "0"
 */
export function formatCoord(v: number): string {
  const rounded = Number(v.toFixed(3))
  if (Object.is(rounded, -0) || Math.abs(rounded) < 1e-9) return '0'
  return rounded.toString()
}

/**
 * Chooses major step (1, 2, or 5 * 10^k).
 * At default viewport [-10, 10] with typical panel width, picks step = 5 (0, 5, 10, ...).
 */
function niceStep(range: number, targetMajorTicks: number): number {
  const rough = range / Math.max(2, targetMajorTicks)
  const pow = Math.pow(10, Math.floor(Math.log10(rough)))
  const norm = rough / pow
  if (norm < 1.5) return 1 * pow
  if (norm < 3.5) return 2 * pow
  if (norm < 7.5) return 5 * pow
  return 10 * pow
}

function formatTick(v: number): string {
  if (Math.abs(v) < 1e-10) return '0'
  if (Math.abs(v) >= 1e5 || Math.abs(v) < 1e-4) return v.toExponential(1)
  return Number(v.toPrecision(6)).toString()
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return `rgba(37, 99, 235, ${alpha})`
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function isDashed(op: InequalityOp | null): boolean {
  return op === '<' || op === '>'
}

function bisectRoot(
  f: (x: number) => number,
  lo: number,
  hi: number,
  iters = 22,
): number | null {
  let a = lo
  let b = hi
  let fa = f(a)
  let fb = f(b)
  if (!Number.isFinite(fa) || !Number.isFinite(fb)) return null
  if (Math.abs(fa) < 1e-10) return a
  if (Math.abs(fb) < 1e-10) return b
  if (fa * fb > 0) return null

  for (let i = 0; i < iters; i++) {
    const mid = (a + b) / 2
    const fm = f(mid)
    if (!Number.isFinite(fm)) return null
    if (Math.abs(fm) < 1e-10) return mid
    if (fa * fm <= 0) {
      b = mid
      fb = fm
    } else {
      a = mid
      fa = fm
    }
  }
  return (a + b) / 2
}

function addUniquePoint(list: KeyPoint[], pt: KeyPoint, vp: Viewport): void {
  if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return
  if (pt.x < vp.xMin || pt.x > vp.xMax || pt.y < vp.yMin || pt.y > vp.yMax) return
  const epsX = (vp.xMax - vp.xMin) * 0.008
  const epsY = (vp.yMax - vp.yMin) * 0.008
  for (const existing of list) {
    if (Math.abs(existing.x - pt.x) < epsX && Math.abs(existing.y - pt.y) < epsY) {
      return
    }
  }
  list.push(pt)
}

/**
 * Computes visible x-intercepts, y-intercepts, and pairwise intersections
 * across all rendered curves (explicit and implicit linear).
 */
export function computeKeyPoints(items: RenderableItem[], vp: Viewport): KeyPoint[] {
  const points: KeyPoint[] = []
  const samples = 240
  const dx = (vp.xMax - vp.xMin) / samples

  type NormFn =
    | { isVertical: false; fn: (x: number) => number; domain: DomainClamp | null }
    | { isVertical: true; xVal: number }

  const curves: NormFn[] = []
  for (const item of items) {
    if (item.kind === 'scatter') continue
    if (item.kind === 'explicit') {
      curves.push({ isVertical: false, fn: item.fn, domain: item.domain })
    } else if (item.kind === 'implicit_linear') {
      if (Math.abs(item.b) < 1e-12) {
        curves.push({ isVertical: true, xVal: item.c / item.a })
      } else {
        const { a, b, c } = item
        curves.push({
          isVertical: false,
          fn: (x) => (c - a * x) / b,
          domain: item.domain,
        })
      }
    }
  }

  // Intercepts
  for (const c of curves) {
    if (c.isVertical) {
      addUniquePoint(points, { x: c.xVal, y: 0, kind: 'x-intercept' }, vp)
      continue
    }
    if (vp.xMin <= 0 && vp.xMax >= 0 && inDomain(0, c.domain)) {
      const y0 = c.fn(0)
      if (Number.isFinite(y0)) {
        addUniquePoint(points, { x: 0, y: y0, kind: 'y-intercept' }, vp)
      }
    }
    let prevX = vp.xMin
    let prevY = inDomain(prevX, c.domain) ? c.fn(prevX) : NaN
    for (let i = 1; i <= samples; i++) {
      const x = vp.xMin + i * dx
      const y = inDomain(x, c.domain) ? c.fn(x) : NaN
      if (Number.isFinite(prevY) && Number.isFinite(y) && prevY * y <= 0) {
        const root = bisectRoot(c.fn, prevX, x)
        if (root !== null && inDomain(root, c.domain)) {
          addUniquePoint(points, { x: root, y: 0, kind: 'x-intercept' }, vp)
        }
      }
      prevX = x
      prevY = y
    }
  }

  // Pairwise intersections
  for (let i = 0; i < curves.length; i++) {
    for (let j = i + 1; j < curves.length; j++) {
      const c1 = curves[i]!
      const c2 = curves[j]!
      if (c1.isVertical && c2.isVertical) continue

      if (c1.isVertical && !c2.isVertical) {
        if (inDomain(c1.xVal, c2.domain)) {
          addUniquePoint(points, { x: c1.xVal, y: c2.fn(c1.xVal), kind: 'intersection' }, vp)
        }
        continue
      }
      if (!c1.isVertical && c2.isVertical) {
        if (inDomain(c2.xVal, c1.domain)) {
          addUniquePoint(points, { x: c2.xVal, y: c1.fn(c2.xVal), kind: 'intersection' }, vp)
        }
        continue
      }
      if (c1.isVertical || c2.isVertical) continue

      const diff = (x: number) => c1.fn(x) - c2.fn(x)
      let prevX = vp.xMin
      let prevD =
        inDomain(prevX, c1.domain) && inDomain(prevX, c2.domain) ? diff(prevX) : NaN

      for (let k = 1; k <= samples; k++) {
        const x = vp.xMin + k * dx
        const d = inDomain(x, c1.domain) && inDomain(x, c2.domain) ? diff(x) : NaN
        if (Number.isFinite(prevD) && Number.isFinite(d) && prevD * d <= 0) {
          const rx = bisectRoot(diff, prevX, x)
          if (rx !== null && inDomain(rx, c1.domain) && inDomain(rx, c2.domain)) {
            addUniquePoint(points, { x: rx, y: c1.fn(rx), kind: 'intersection' }, vp)
          }
        }
        prevX = x
        prevD = d
      }
    }
  }

  return points
}

function drawEndpoint(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  color: string,
  inclusive: boolean,
): void {
  ctx.beginPath()
  ctx.arc(sx, sy, 4, 0, Math.PI * 2)
  if (inclusive) {
    ctx.fillStyle = color
    ctx.fill()
  } else {
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.strokeStyle = color
    ctx.lineWidth = 2
    ctx.stroke()
  }
}

export function renderGraph(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  vp: Viewport,
  items: RenderableItem[],
  trace: TracePoint | null,
  keyPoints: KeyPoint[] = [],
): void {
  const toScreenX = (x: number) => ((x - vp.xMin) / (vp.xMax - vp.xMin)) * width
  const toScreenY = (y: number) =>
    height - ((y - vp.yMin) / (vp.yMax - vp.yMin)) * height

  // Light mode canvas background
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)

  // --- Layer 1: Dynamic Grid & Axes ---
  // Target ~4 major ticks across width so [-10, 10] defaults to step = 5 (0, 5, 10, ...)
  const xMajor = niceStep(vp.xMax - vp.xMin, Math.max(3, Math.round(width / 120)))
  const yMajor = niceStep(vp.yMax - vp.yMin, Math.max(3, Math.round(height / 110)))
  const xMinor = xMajor / 5
  const yMinor = yMajor / 5

  // Minor grid lines
  ctx.lineWidth = 1
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.05)'
  ctx.beginPath()
  for (let x = Math.ceil(vp.xMin / xMinor) * xMinor; x <= vp.xMax; x += xMinor) {
    const sx = toScreenX(x)
    ctx.moveTo(sx, 0)
    ctx.lineTo(sx, height)
  }
  for (let y = Math.ceil(vp.yMin / yMinor) * yMinor; y <= vp.yMax; y += yMinor) {
    const sy = toScreenY(y)
    ctx.moveTo(0, sy)
    ctx.lineTo(width, sy)
  }
  ctx.stroke()

  // Major grid lines
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)'
  ctx.beginPath()
  for (let x = Math.ceil(vp.xMin / xMajor) * xMajor; x <= vp.xMax; x += xMajor) {
    const sx = toScreenX(x)
    ctx.moveTo(sx, 0)
    ctx.lineTo(sx, height)
  }
  for (let y = Math.ceil(vp.yMin / yMajor) * yMajor; y <= vp.yMax; y += yMajor) {
    const sy = toScreenY(y)
    ctx.moveTo(0, sy)
    ctx.lineTo(width, sy)
  }
  ctx.stroke()

  // Axes
  const originX = toScreenX(0)
  const originY = toScreenY(0)
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.6)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  if (originX >= 0 && originX <= width) {
    ctx.moveTo(originX, 0)
    ctx.lineTo(originX, height)
  }
  if (originY >= 0 && originY <= height) {
    ctx.moveTo(0, originY)
    ctx.lineTo(width, originY)
  }
  ctx.stroke()

  // Tick labels
  ctx.fillStyle = '#475569'
  ctx.font = '11px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  const labelY = Math.min(Math.max(originY + 4, 4), height - 16)
  for (let x = Math.ceil(vp.xMin / xMajor) * xMajor; x <= vp.xMax; x += xMajor) {
    if (Math.abs(x) < xMajor * 1e-6) continue
    ctx.fillText(formatTick(x), toScreenX(x), labelY)
  }
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  const labelX = Math.min(Math.max(originX - 6, 36), width - 6)
  for (let y = Math.ceil(vp.yMin / yMajor) * yMajor; y <= vp.yMax; y += yMajor) {
    if (Math.abs(y) < yMajor * 1e-6) continue
    ctx.fillText(formatTick(y), labelX, toScreenY(y))
  }
  if (originX >= 6 && originX <= width - 6 && originY >= 6 && originY <= height - 14) {
    ctx.fillText('0', originX - 5, originY + 9)
  }

  // --- Layer 2: Curves, Inequalities & Scatter ---
  const samples = Math.max(400, Math.floor(width * 1.5))
  const dx = (vp.xMax - vp.xMin) / samples
  const yJumpLimit = height * 0.9

  for (const item of items) {
    if (item.kind === 'scatter') {
      ctx.fillStyle = item.color
      for (const p of item.points) {
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue
        const sx = toScreenX(p.x)
        const sy = toScreenY(p.y)
        ctx.beginPath()
        ctx.arc(sx, sy, 4.5, 0, Math.PI * 2)
        ctx.fill()
      }
      continue
    }

    if (item.kind === 'implicit_linear') {
      const { a, b, c, inequality, domain, color } = item
      const isVertical = Math.abs(b) < 1e-12

      if (isVertical) {
        const xVal = c / a
        const sx = toScreenX(xVal)
        if (inequality) {
          ctx.fillStyle = hexToRgba(color, 0.14)
          const shadeRight =
            (a > 0 && (inequality === '>' || inequality === '>=')) ||
            (a < 0 && (inequality === '<' || inequality === '<='))
          if (shadeRight) ctx.fillRect(sx, 0, width - sx, height)
          else ctx.fillRect(0, 0, sx, height)
        }
        ctx.save()
        ctx.strokeStyle = color
        ctx.lineWidth = 2.2
        if (isDashed(inequality)) ctx.setLineDash([7, 5])
        ctx.beginPath()
        ctx.moveTo(sx, 0)
        ctx.lineTo(sx, height)
        ctx.stroke()
        ctx.restore()
        continue
      }

      const fn = (x: number) => (c - a * x) / b
      let effOp: InequalityOp | null = inequality
      if (inequality && b < 0) {
        effOp =
          inequality === '<'
            ? '>'
            : inequality === '<='
              ? '>='
              : inequality === '>'
                ? '<'
                : '<='
      }
      drawExplicitCurve(
        ctx,
        width,
        height,
        vp,
        toScreenX,
        toScreenY,
        fn,
        color,
        effOp,
        domain,
        samples,
        dx,
        yJumpLimit,
      )
      continue
    }

    drawExplicitCurve(
      ctx,
      width,
      height,
      vp,
      toScreenX,
      toScreenY,
      item.fn,
      item.color,
      item.inequality,
      item.domain,
      samples,
      dx,
      yJumpLimit,
    )
  }

  // --- Layer 2b: Key points (intercepts & intersections) ---
  for (const kp of keyPoints) {
    const sx = toScreenX(kp.x)
    const sy = toScreenY(kp.y)
    ctx.beginPath()
    ctx.arc(sx, sy, 3.8, 0, Math.PI * 2)
    ctx.fillStyle = '#94a3b8'
    ctx.fill()
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 1.2
    ctx.stroke()
  }

  // --- Layer 3: Hover / Snap Trace Dot ---
  if (trace && Number.isFinite(trace.y)) {
    const sx = toScreenX(trace.x)
    const sy = toScreenY(trace.y)
    if (sx >= 0 && sx <= width && sy >= 0 && sy <= height) {
      ctx.fillStyle = trace.color
      ctx.beginPath()
      ctx.arc(sx, sy, 5, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 1.8
      ctx.stroke()

      const label = `(${formatCoord(trace.x)}, ${formatCoord(trace.y)})`
      ctx.font = '12px system-ui, sans-serif'
      const tw = ctx.measureText(label).width
      const bx = Math.min(Math.max(sx + 10, 4), width - tw - 14)
      const by = Math.max(sy - 26, 4)

      ctx.fillStyle = 'rgba(255, 255, 255, 0.96)'
      ctx.fillRect(bx - 4, by - 2, tw + 8, 20)
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.2)'
      ctx.lineWidth = 1
      ctx.strokeRect(bx - 4, by - 2, tw + 8, 20)

      ctx.fillStyle = '#0f172a'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      ctx.fillText(label, bx, by + 2)
    }
  }
}

function drawExplicitCurve(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  vp: Viewport,
  toScreenX: (x: number) => number,
  toScreenY: (y: number) => number,
  fn: (x: number) => number,
  color: string,
  inequality: InequalityOp | null,
  domain: DomainClamp | null,
  samples: number,
  dx: number,
  yJumpLimit: number,
): void {
  if (inequality) {
    const shadeAbove = inequality === '>' || inequality === '>='
    const yEdge = shadeAbove ? 0 : height
    ctx.fillStyle = hexToRgba(color, 0.14)
    ctx.beginPath()
    let started = false
    let lastSx = 0
    for (let i = 0; i <= samples; i++) {
      const x = vp.xMin + i * dx
      if (!inDomain(x, domain)) {
        if (started) {
          ctx.lineTo(lastSx, yEdge)
          ctx.closePath()
          started = false
        }
        continue
      }
      const y = fn(x)
      if (!Number.isFinite(y)) continue
      const sx = toScreenX(x)
      const sy = toScreenY(y)
      if (!started) {
        ctx.moveTo(sx, yEdge)
        ctx.lineTo(sx, sy)
        started = true
      } else {
        ctx.lineTo(sx, sy)
      }
      lastSx = sx
    }
    if (started) {
      ctx.lineTo(lastSx, yEdge)
      ctx.closePath()
    }
    ctx.fill()
  }

  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = 2.2
  if (isDashed(inequality)) ctx.setLineDash([7, 5])
  ctx.beginPath()
  let drawing = false
  let prevSy = 0

  for (let i = 0; i <= samples; i++) {
    const x = vp.xMin + i * dx
    if (!inDomain(x, domain)) {
      drawing = false
      continue
    }
    const y = fn(x)
    if (!Number.isFinite(y)) {
      drawing = false
      continue
    }
    const sx = toScreenX(x)
    const sy = toScreenY(y)
    if (!drawing || Math.abs(sy - prevSy) > yJumpLimit) {
      ctx.moveTo(sx, sy)
      drawing = true
    } else {
      ctx.lineTo(sx, sy)
    }
    prevSy = sy
  }
  ctx.stroke()
  ctx.restore()

  if (domain) {
    if (domain.min !== null && domain.min >= vp.xMin && domain.min <= vp.xMax) {
      const y = fn(domain.min)
      if (Number.isFinite(y)) {
        drawEndpoint(ctx, toScreenX(domain.min), toScreenY(y), color, domain.minInclusive)
      }
    }
    if (domain.max !== null && domain.max >= vp.xMin && domain.max <= vp.xMax) {
      const y = fn(domain.max)
      if (Number.isFinite(y)) {
        drawEndpoint(ctx, toScreenX(domain.max), toScreenY(y), color, domain.maxInclusive)
      }
    }
  }
}
