export type UserFunctionMap = Record<string, (arg: number) => number>
export type CompiledBinaryFn = (x: number, y: number) => number

type Token =
  | { type: 'num'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: string }
  | { type: 'lparen' }
  | { type: 'rparen' }

const BUILTIN_FNS: Record<string, (v: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  sqrt: Math.sqrt,
  abs: Math.abs,
  log: Math.log10,
  ln: Math.log,
  floor: Math.floor,
  ceil: Math.ceil,
}

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
}

const PRECEDENCE: Record<string, number> = {
  '+': 1,
  '-': 1,
  '*': 2,
  '/': 2,
  'u-': 3,
  '^': 4,
}

const RIGHT_ASSOC = new Set(['^', 'u-'])

function isFnName(name: string, userFns: UserFunctionMap): boolean {
  return name in BUILTIN_FNS || name in userFns
}

function tokenize(raw: string, userFns: UserFunctionMap): Token[] {
  const tokens: Token[] = []
  let i = 0

  while (i < raw.length) {
    const ch = raw[i]!
    if (/\s/.test(ch)) {
      i++
      continue
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = ''
      while (i < raw.length && /[0-9.]/.test(raw[i]!)) numStr += raw[i++]
      const value = Number(numStr)
      if (!Number.isFinite(value)) throw new Error(`Invalid number "${numStr}"`)
      tokens.push({ type: 'num', value })
      continue
    }
    if (/[a-zA-Z]/.test(ch)) {
      let id = ''
      while (i < raw.length && /[a-zA-Z0-9]/.test(raw[i]!)) id += raw[i++]
      tokens.push({ type: 'ident', value: id.toLowerCase() })
      continue
    }
    if ('+-*/^'.includes(ch)) {
      tokens.push({ type: 'op', value: ch })
      i++
      continue
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' })
      i++
      continue
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' })
      i++
      continue
    }
    throw new Error(`Unexpected character "${ch}"`)
  }

  // Insert implicit multiplication (skip between function name and '(')
  const out: Token[] = []
  for (let k = 0; k < tokens.length; k++) {
    const cur = tokens[k]!
    const prev = out[out.length - 1]
    if (prev) {
      const prevEndsValue =
        prev.type === 'num' ||
        prev.type === 'rparen' ||
        (prev.type === 'ident' && !isFnName(prev.value, userFns))
      const curStartsValue =
        cur.type === 'num' || cur.type === 'ident' || cur.type === 'lparen'
      if (prevEndsValue && curStartsValue) {
        out.push({ type: 'op', value: '*' })
      }
    }
    out.push(cur)
  }
  return out
}

export function compileExpression(
  raw: string,
  userFns: UserFunctionMap = {},
  paramX = 'x',
  paramY?: string,
): CompiledBinaryFn {
  if (!raw.trim()) throw new Error('Empty expression')
  const tokens = tokenize(raw, userFns)

  const output: Token[] = []
  const stack: Token[] = []

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]!
    if (tok.type === 'num') {
      output.push(tok)
    } else if (tok.type === 'ident') {
      if (tok.value === paramX || tok.value === paramY || tok.value in CONSTANTS) {
        output.push(tok)
      } else if (isFnName(tok.value, userFns)) {
        stack.push(tok)
      } else {
        throw new Error(`Unknown identifier "${tok.value}"`)
      }
    } else if (tok.type === 'op') {
      const prev = tokens[i - 1]
      const isUnary = tok.value === '-' && (!prev || prev.type === 'op' || prev.type === 'lparen')
      const opTok: Token = isUnary ? { type: 'op', value: 'u-' } : tok
      while (stack.length > 0) {
        const top = stack[stack.length - 1]!
        if (top.type === 'ident' && isFnName(top.value, userFns)) {
          output.push(stack.pop()!)
        } else if (
          top.type === 'op' &&
          (PRECEDENCE[top.value]! > PRECEDENCE[opTok.value]! ||
            (PRECEDENCE[top.value]! === PRECEDENCE[opTok.value]! && !RIGHT_ASSOC.has(opTok.value)))
        ) {
          output.push(stack.pop()!)
        } else {
          break
        }
      }
      stack.push(opTok)
    } else if (tok.type === 'lparen') {
      stack.push(tok)
    } else if (tok.type === 'rparen') {
      let found = false
      while (stack.length > 0) {
        const top = stack.pop()!
        if (top.type === 'lparen') {
          found = true
          break
        }
        output.push(top)
      }
      if (!found) throw new Error('Mismatched parentheses')
      if (stack.length > 0 && stack[stack.length - 1]!.type === 'ident') {
        output.push(stack.pop()!)
      }
    }
  }

  while (stack.length > 0) {
    const top = stack.pop()!
    if (top.type === 'lparen') throw new Error('Mismatched parentheses')
    output.push(top)
  }

  return (x: number, y: number) => {
    const evalStack: number[] = []
    for (const tok of output) {
      if (tok.type === 'num') {
        evalStack.push(tok.value)
      } else if (tok.type === 'ident') {
        if (tok.value === paramX) evalStack.push(x)
        else if (tok.value === paramY) evalStack.push(y)
        else if (tok.value in CONSTANTS) evalStack.push(CONSTANTS[tok.value]!)
        else if (tok.value in BUILTIN_FNS) {
          const a = evalStack.pop()
          if (a === undefined) return NaN
          evalStack.push(BUILTIN_FNS[tok.value]!(a))
        } else if (tok.value in userFns) {
          const a = evalStack.pop()
          if (a === undefined) return NaN
          evalStack.push(userFns[tok.value]!(a))
        }
      } else if (tok.type === 'op') {
        if (tok.value === 'u-') {
          const a = evalStack.pop()
          if (a === undefined) return NaN
          evalStack.push(-a)
        } else {
          const b = evalStack.pop()
          const a = evalStack.pop()
          if (a === undefined || b === undefined) return NaN
          switch (tok.value) {
            case '+': evalStack.push(a + b); break
            case '-': evalStack.push(a - b); break
            case '*': evalStack.push(a * b); break
            case '/': evalStack.push(a / b); break
            case '^': evalStack.push(Math.pow(a, b)); break
          }
        }
      }
    }
    return evalStack.length === 1 ? evalStack[0]! : NaN
  }
}
