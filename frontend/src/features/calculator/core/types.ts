export type InequalityOp = '<' | '<=' | '>' | '>='

export interface DomainClamp {
  min: number | null
  max: number | null
  minInclusive: boolean
  maxInclusive: boolean
}

export interface Viewport {
  xMin: number
  xMax: number
  yMin: number
  yMax: number
}

export type RegressionModel =
  | 'linear'
  | 'quadratic'
  | 'cubic'
  | 'quartic'
  | 'exponential'

export interface DataPoint {
  x: number
  y: number
}

export interface TableRowInput {
  x: string
  y: string
}

export interface DataPoint {
  x: number
  y: number
}

export interface RegressionResult {
  model: RegressionModel
  params: Record<string, number>
  r2: number
  r: number | null // Populated for linear regression
  equation: string
  latexEquation: string
  evaluate: (x: number) => number
}

export type CompiledEntry =
  | {
      kind: 'function_def'
      name: string
      param: string
      fn: (arg: number) => number
      inequality: InequalityOp | null
      domain: DomainClamp | null
      plot: boolean
    }
  | {
      kind: 'explicit'
      fn: (x: number) => number
      inequality: InequalityOp | null
      domain: DomainClamp | null
    }
  | {
      kind: 'implicit_linear'
      a: number
      b: number
      c: number
      inequality: InequalityOp | null
      domain: DomainClamp | null
    }
  | {
      kind: 'numeric'
      value: number
    }

export interface ExpressionEntry {
  id: string
  raw: string
  color: string
  visible: boolean
  error: string | null
  numericValue: number | null
  compiled: CompiledEntry | null
}

export interface TableEntry {
  id: string
  name: string
  color: string
  visible: boolean
  showResiduals: boolean
  rows: TableRowInput[]
  model: RegressionModel | null
  regression: RegressionResult | null
}

export type CalcItem =
  | { kind: 'expression'; data: ExpressionEntry }
  | { kind: 'table'; data: TableEntry }

export interface TracePoint {
  x: number
  y: number
  color: string
}

export const DEFAULT_VIEWPORT: Viewport = {
  xMin: -10,
  xMax: 10,
  yMin: -6,
  yMax: 6,
}

export const EXPR_PALETTE = [
  '#2563eb', // blue
  '#dc2626', // red
  '#059669', // green
  '#d97706', // amber
  '#7c3aed', // violet
  '#0891b2', // cyan
] as const
