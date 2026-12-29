export function latexToExpr(latex: string): string {
  let s = latex.trim()
  if (!s) return ''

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
    .replace(/\\sqrt\{([^{}]+)\}/g, 'sqrt($1)')
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '(($1)/($2))')
    .replace(/\^\{([^{}]+)\}/g, '^($1)')
    .replace(/\\ /g, ' ')

  // Second pass for simple nested \frac or \sqrt
  let prev = ''
  while (prev !== s) {
    prev = s
    s = s
      .replace(/\\sqrt\{([^{}]+)\}/g, 'sqrt($1)')
      .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '(($1)/($2))')
      .replace(/\^\{([^{}]+)\}/g, '^($1)')
  }

  return s.trim()
}
