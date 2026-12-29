import type { DomainClamp, InequalityOp, CompiledEntry } from './types'
import { compileExpression, type UserFunctionMap } from './evaluator'
import { latexToExpr } from './latexToExpr'

export function extractDomainClamp(input: string): {
  expr: string
  domain: DomainClamp | null
} {
  const match = input.match(/\{([^}]+)\}\s*$/)
  if (!match) return { expr: input.trim(), domain: null }

  const expr = input.slice(0, match.index).trim()
  const rawClamp = match[1]!.replace(/\s+/g, '')

  // Supports forms: 0<x<5, -2<=x<=4, x>0, x<=3
  const compound = rawClamp.match(/^(-?\d*\.?\d+)(<=|<)x(<=|<)(-?\d*\.?\d+)$/i)
  if (compound) {
    return {
      expr,
      domain: {
        min: Number(compound[1]),
        minInclusive: compound[2] === '<=',
        max: Number(compound[4]),
        maxInclusive: compound[3] === '<=',
      },
    }
  }

  const singleRight = rawClamp.match(/^x(<=|<|>=|>)(-?\d*\.?\d+)$/i)
  if (singleRight) {
    const op = singleRight[1]!
    const val = Number(singleRight[2])
    if (op === '>' || op === '>=') {
      return {
        expr,
        domain: { min: val, minInclusive: op === '>=', max: null, maxInclusive: false },
      }
    }
    return {
      expr,
      domain: { min: null, minInclusive: false, max: val, maxInclusive: op === '<=' },
    }
  }

  throw new Error(`Invalid domain clamp "{${rawClamp}}"`)
}

export function inDomain(x: number, domain: DomainClamp | null): boolean {
  if (!domain) return true
  if (domain.min !== null) {
    if (domain.minInclusive ? x < domain.min : x <= domain.min) return false
  }
  if (domain.max !== null) {
    if (domain.maxInclusive ? x > domain.max : x >= domain.max) return false
  }
  return true
}

function splitRelation(input: string): {
  lhs: string
  op: InequalityOp | '=' | null
  rhs: string
} {
  const match = input.match(/(<=|>=|<|>|=)/)
  if (!match || match.index === undefined) {
    return { lhs: input.trim(), op: null, rhs: '' }
  }
  const op = match[1]! as InequalityOp | '='
  return {
    lhs: input.slice(0, match.index).trim(),
    op,
    rhs: input.slice(match.index + op.length).trim(),
  }
}

/**
 * Parses strictly linear implicit equations of the form Ax + By = C
 * by testing linearity at 3 points. Rejects non-linear implicit forms.
 */
function tryParseImplicitLinear(
  lhs: string,
  rhs: string,
  userFns: UserFunctionMap,
): { a: number; b: number; c: number } | null {
  if (!/y/i.test(lhs + rhs)) return null

  const expr = `(${lhs}) - (${rhs})`
  const fnXY = compileExpression(expr, userFns, 'x', 'y')

  const f00 = fnXY(0, 0)
  const f10 = fnXY(1, 0)
  const f01 = fnXY(0, 1)
  if (![f00, f10, f01].every(Number.isFinite)) return null

  const a = f10 - f00
  const b = f01 - f00
  const c = -f00

  // Verify linearity at test points to reject circles/hyperbolas/xy terms
  const tests: [number, number][] = [
    [2, 3],
    [-1.5, 4],
    [3.2, -2.1],
  ]
  for (const [tx, ty] of tests) {
    const expected = a * tx + b * ty - c
    const actual = fnXY(tx, ty)
    if (!Number.isFinite(actual) || Math.abs(actual - expected) > 1e-6) {
      throw new Error('Only linear implicit equations (Ax + By = C) are supported')
    }
  }

  if (Math.abs(a) < 1e-12 && Math.abs(b) < 1e-12) {
    throw new Error('Equation has no x or y terms')
  }
  return { a, b, c }
}

export function parseAndCompile(
  rawInput: string,
  userFns: UserFunctionMap,
): CompiledEntry {
  const normalized = latexToExpr(rawInput)
  const { expr, domain } = extractDomainClamp(normalized)

  if (!expr) throw new Error('Empty expression')

  const { lhs, op, rhs } = splitRelation(expr)
  const inequality: InequalityOp | null = op && op !== '=' ? op : null

  // 1. Named function definition: f(t) = 7t - 5
  const fnDef = lhs.match(/^([a-zA-Z][a-zA-Z0-9]*)\s*\(\s*([a-zA-Z])\s*\)$/)
  if (op && fnDef) {
    const name = fnDef[1]!.toLowerCase()
    const param = fnDef[2]!.toLowerCase()
    const compiled = compileExpression(rhs, userFns, param)
    return {
      kind: 'function_def',
      name,
      param,
      fn: (arg: number) => compiled(arg, 0),
      inequality,
      domain,
      plot: true,
    }
  }

  // 2. Explicit y = ... or y <= ...
  if (op && lhs.toLowerCase() === 'y' && !/y/i.test(rhs)) {
    const compiled = compileExpression(rhs, userFns, 'x')
    return {
      kind: 'explicit',
      fn: (x: number) => compiled(x, 0),
      inequality,
      domain,
    }
  }

  // 2b. Vertical linear relations: x = 3, x < 3, x >= -2
  if (op && lhs.toLowerCase() === 'x' && !/[xy]/i.test(rhs)) {
    const valFn = compileExpression(rhs, userFns, 'x')
    const xVal = valFn(0, 0)
    if (!Number.isFinite(xVal)) throw new Error('Invalid vertical line value')
    return {
      kind: 'implicit_linear',
      a: 1,
      b: 0,
      c: xVal,
      inequality,
      domain,
    }
  }

  // 3. Implicit linear Ax + By = C (or inequality)
  if (op) {
    const lin = tryParseImplicitLinear(lhs, rhs, userFns)
    if (lin) {
      return {
        kind: 'implicit_linear',
        ...lin,
        inequality,
        domain,
      }
    }
  }

  // 4. Standalone expression: numeric float if no `x`, otherwise plot as y = expr
  const compiled = compileExpression(expr, userFns, 'x')
  const stripped = expr.replace(/\bexp\b/gi, '')
  const usesX = /(?<![a-zA-Z])x(?![a-zA-Z])/i.test(stripped)
  if (!usesX) {
    const value = compiled(0, 0)
    if (!Number.isFinite(value)) throw new Error('Expression does not evaluate to a finite number')
    return { kind: 'numeric', value }
  }

  return {
    kind: 'explicit',
    fn: (x: number) => compiled(x, 0),
    inequality: null,
    domain,
  }
}
