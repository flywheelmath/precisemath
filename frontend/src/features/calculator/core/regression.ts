import type { DataPoint, RegressionModel, RegressionResult } from './types'

function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = b.length
  const M = A.map((row, i) => [...row, b[i]!])

  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r]![col]!) > Math.abs(M[pivot]![col]!)) pivot = r
    }
    if (Math.abs(M[pivot]![col]!) < 1e-12) return null
    ;[M[col], M[pivot]] = [M[pivot]!, M[col]!]

    const div = M[col]![col]!
    for (let j = col; j <= n; j++) M[col]![j]! /= div

    for (let r = 0; r < n; r++) {
      if (r === col) continue
      const factor = M[r]![col]!
      for (let j = col; j <= n; j++) {
        M[r]![j]! -= factor * M[col]![j]!
      }
    }
  }
  return M.map((row) => row[n]!)
}

function computeR2(points: DataPoint[], predict: (x: number) => number): number {
  const meanY = points.reduce((s, p) => s + p.y, 0) / points.length
  let ssTot = 0
  let ssRes = 0
  for (const p of points) {
    ssTot += (p.y - meanY) ** 2
    ssRes += (p.y - predict(p.x)) ** 2
  }
  return ssTot === 0 ? 1 : 1 - ssRes / ssTot
}

function fmt(n: number): string {
  return Number(n.toPrecision(4)).toString()
}

function fmtTerm(coeff: number, variable: string, isFirst = false): string {
  if (Math.abs(coeff) < 1e-10) return ''
  const sign = coeff < 0 ? (isFirst ? '-' : ' - ') : isFirst ? '' : ' + '
  const abs = Math.abs(coeff)
  return `${sign}${fmt(abs)}${variable}`
}

function fitPoly(points: DataPoint[], degree: 1 | 2 | 3 | 4): RegressionResult | null {
  if (points.length < degree + 1) return null
  const m = degree + 1
  const A: number[][] = Array.from({ length: m }, () => Array(m).fill(0))
  const b: number[] = Array(m).fill(0)

  for (const p of points) {
    for (let i = 0; i < m; i++) {
      b[i]! += p.y * p.x ** i
      for (let j = 0; j < m; j++) {
        A[i]![j]! += p.x ** (i + j)
      }
    }
  }

  const coeffs = solveLinearSystem(A, b)
  if (!coeffs) return null

  const evaluate = (x: number) =>
    coeffs.reduce((sum, c, power) => sum + c * x ** power, 0)
  const r2 = computeR2(points, evaluate)

  if (degree === 1) {
    const [c0, c1] = coeffs
    const r = Math.sqrt(Math.max(0, r2)) * (c1! < 0 ? -1 : 1)
    const eq = `y = ${fmt(c1!)}x + ${fmt(c0!)}`
    const latex = `y = ${fmtTerm(c1!, 'x', true)}${fmtTerm(c0!, '')}`
    return {
      model: 'linear',
      params: { m: c1!, b: c0! },
      r2,
      r,
      equation: eq,
      latexEquation: latex,
      evaluate,
    }
  }

  if (degree === 2) {
    const [c0, c1, c2] = coeffs
    const eq = `y = ${fmt(c2!)}x^2 + ${fmt(c1!)}x + ${fmt(c0!)}`
    const latex = `y = ${fmtTerm(c2!, 'x^{2}', true)}${fmtTerm(c1!, 'x')}${fmtTerm(c0!, '')}`
    return { model: 'quadratic', params: { a: c2!, b: c1!, c: c0! }, r2, r: null, equation: eq, latexEquation: latex, evaluate }
  }

  if (degree === 3) {
    const [c0, c1, c2, c3] = coeffs
    const eq = `y = ${fmt(c3!)}x^3 + ${fmt(c2!)}x^2 + ${fmt(c1!)}x + ${fmt(c0!)}`
    const latex = `y = ${fmtTerm(c3!, 'x^{3}', true)}${fmtTerm(c2!, 'x^{2}')}${fmtTerm(c1!, 'x')}${fmtTerm(c0!, '')}`
    return { model: 'cubic', params: { a: c3!, b: c2!, c: c1!, d: c0! }, r2, r: null, equation: eq, latexEquation: latex, evaluate }
  }

  const [c0, c1, c2, c3, c4] = coeffs
  const eq = `y = ${fmt(c4!)}x^4 + ${fmt(c3!)}x^3 + ${fmt(c2!)}x^2 + ${fmt(c1!)}x + ${fmt(c0!)}`
  const latex = `y = ${fmtTerm(c4!, 'x^{4}', true)}${fmtTerm(c3!, 'x^{3}')}${fmtTerm(c2!, 'x^{2}')}${fmtTerm(c1!, 'x')}${fmtTerm(c0!, '')}`
  return { model: 'quartic', params: { a: c4!, b: c3!, c: c2!, d: c1!, e: c0! }, r2, r: null, equation: eq, latexEquation: latex, evaluate }
}

export function fitRegression(
  points: DataPoint[],
  model: RegressionModel,
): RegressionResult | null {
  const valid = points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
  if (valid.length < 2) return null

  if (model === 'linear') return fitPoly(valid, 1)
  if (model === 'quadratic') return fitPoly(valid, 2)
  if (model === 'cubic') return fitPoly(valid, 3)
  if (model === 'quartic') return fitPoly(valid, 4)

  // Exponential: y = a * e^(bx)  =>  ln(y) = ln(a) + b*x
  const pos = valid.filter((p) => p.y > 0)
  if (pos.length < 2) return null
  const logPoints = pos.map((p) => ({ x: p.x, y: Math.log(p.y) }))
  const lin = fitPoly(logPoints, 1)
  if (!lin) return null

  const a = Math.exp(lin.params.b!)
  const b = lin.params.m!
  const evaluate = (x: number) => a * Math.exp(b * x)

  return {
    model: 'exponential',
    params: { a, b },
    r2: computeR2(pos, evaluate),
    r: null,
    equation: `y = ${fmt(a)}e^(${fmt(b)}x)`,
    latexEquation: `y = ${fmt(a)}e^{${fmt(b)}x}`,
    evaluate,
  }
}
