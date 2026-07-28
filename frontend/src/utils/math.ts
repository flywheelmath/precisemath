import katex from 'katex';
import 'katex/dist/katex.min.css';

/**
 * Safely parses text containing inline math ($...$) and renders it to HTML strings.
 */
export function parsePromptMath(text: string): string {
  if (!text) return '';
  
  // Splits the string into math segments and regular text segments
  const parts = text.split(/(\$.*?\$)/g);
  
  return parts.map(part => {
    if (part.startsWith('$') && part.endsWith('$')) {
      const mathExpression = part.slice(1, -1); // Extracts the expression inside the $'s
      try {
        // Generates pure HTML strings directly from the raw string token
        return katex.renderToString(mathExpression, { 
          displayMode: false, 
          throwOnError: false 
        });
      } catch (err) {
        console.error("KaTeX compilation error:", err);
        return part; // Fallback to raw text if it chokes
      }
    }
    return part; // Return regular text unchanged
  }).join('');
}
