import { plainMath } from '../screens/student/learning-paths/lesson-screen/utils/plainMath';

const SUB = '₀₁₂₃₄₅₆₇₈₉';
const LETTERS: Record<string, string> = {
  gamma: 'γ', delta: 'δ', Delta: 'Δ', lambda: 'λ', mu: 'μ', rho: 'ρ', sigma: 'σ', Sigma: 'Σ', phi: 'φ', omega: 'ω', Omega: 'Ω',
  therefore: '∴', because: '∵', angle: '∠', triangle: '△', parallel: '∥', perp: '⊥', cong: '≅', sim: '∼', propto: '∝',
  sum: '∑', int: '∫', in: '∈', cup: '∪', cap: '∩', ldots: '…', dots: '…', cdots: '…', implies: '⇒', iff: '⇔', qquad: ' ',
};

function piece(math: string): string {
  const s = math
    .replace(/\\(?:begin|end)\{[^}]*\}/g, '')
    .replace(/\\\\(?:\[[^\]]*\])?/g, '\n').replace(/&/g, '')
    .replace(/\\(?:dfrac|tfrac)\b/g, '\\frac')
    .replace(/\\(?:boxed|textbf|mathbf|mathbb|operatorname|overline|vec)\{([^{}]*)\}/g, '$1')
    .replace(/_\{(\d+)\}|_(\d)/g, (_m, a: string, b: string) => (a ?? b).split('').map((d) => SUB[+d]).join(''));
  return plainMath(s)
    .replace(/_\{?([A-Za-z]+)\}?/g, ' $1')
    .replace(/\\([A-Za-z]+)/g, (_m, name: string) => LETTERS[name] ?? name)
    .split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
}

/**
 * The AI writes maths as LaTeX ("\( x^2 \)", "\[ \frac{1}{2} \]", "$\sqrt{49}$"); the chat
 * has no LaTeX renderer, so it is written out as plain maths ("x²", "1/2", "√49").
 * Money ("$5 and $10") is left alone.
 */
export function chatMath(text: string): string {
  if (!/[\\$]/.test(text)) return text;
  return text
    .replace(/\\\[([\s\S]*?)\\\]/g, (_m, m: string) => `\n${piece(m)}\n`)
    .replace(/\$\$([\s\S]+?)\$\$/g, (_m, m: string) => `\n${piece(m)}\n`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_m, m: string) => piece(m))
    .replace(/\$([^\s$](?:[^$\n]*[^\s$])?)\$(?!\d)/g, (whole, m: string) => (/[\\^_=]|^[A-Za-z]$/.test(m) ? piece(m) : whole))
    // Maths written without marks, or a mark whose other half has not arrived yet.
    .replace(/\\[()[\]]/g, '')
    .split('\n').map((l) => (/\\[A-Za-z]{2,}/.test(l) && !/\$\d/.test(l) ? piece(l) : l)).join('\n');
}
