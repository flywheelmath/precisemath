export function latexToExpr(latex: string): string {
  let s = latex.trim()
  if (!s) return ''

  s = s.replace(/#\?/g, '').replace(/\\placeholder\{\}/g, '')

  let prev = ''
  while (prev !== s) {
    prev = s
    s = s
      .replace(/\\sqrt\[([^\]]+)\]\{([^{}]*)\}/g, 'nroot($1,$2)')
      .replace(/\\sqrt\{([^{}]*)\}/g, 'sqrt($1)')
      .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '(($1)/($2))')
      .replace(/\^\{([^{}]*)\}/g, '^($1)')
  }

  // 3. Single-char shorthand (\sqrt2, \frac12)
  s = s
    .replace(/\\sqrt([0-9a-zA-Z])/g, 'sqrt($1)')
    .replace(/\\frac([0-9a-zA-Z])([0-9a-zA-Z])/g, '(($1)/($2))')

  // 4. Remaining LaTeX tokens
  s = s
    .replace(/\\left|\\right/g, '')
    .replace(/\\cdot|\\times/g, '*')
    .replace(/\\div/g, '/')
    .replace(/\\le/g, '<=')
    .replace(/\\ge/g, '>=')
    .replace(/\\pi/g, 'pi')
    .replace(/\\theta/g, 'theta')
    .replace(/\\\{/g, '{')
    .replace(/\\\}/g, '}')
    .replace(/\\(sin|cos|tan|log|ln|abs|floor|ceil)\b/g, '$1')
    .replace(/\\ /g, ' ')

  return s.trim()
}
