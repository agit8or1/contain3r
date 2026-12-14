/**
 * A small, sandboxed arithmetic language for assembly formulas (MATERIAL-ESTIMATING.md §2).
 * The formula text a user sees is exactly what is evaluated: no `eval`, no property access, no
 * calls other than the whitelisted functions below.
 *
 *   expr   := term (('+' | '-') term)*
 *   term   := unary (('*' | '/') unary)*
 *   unary  := '-' unary | power
 *   power  := atom ('^' unary)?
 *   atom   := number | name | name '(' expr (',' expr)* ')' | '(' expr ')'
 */

export type Node =
  | { t: 'num'; v: number }
  | { t: 'var'; name: string }
  | { t: 'neg'; a: Node }
  | { t: 'bin'; op: '+' | '-' | '*' | '/' | '^'; a: Node; b: Node }
  | { t: 'call'; fn: FnName; args: Node[] };

const FNS = {
  ceil: (x: number) => Math.ceil(x - 1e-9),
  floor: (x: number) => Math.floor(x + 1e-9),
  round: (x: number) => Math.round(x),
  sqrt: Math.sqrt,
  abs: Math.abs,
  min: Math.min,
  max: Math.max,
} as const;
export type FnName = keyof typeof FNS;
const ARITY: Record<FnName, [number, number]> = { ceil: [1, 1], floor: [1, 1], round: [1, 1], sqrt: [1, 1], abs: [1, 1], min: [1, 8], max: [1, 8] };

export class ExprError extends Error {}

const TOKEN = /\s*(?:(\d+(?:\.\d+)?|\.\d+)|([A-Za-z_][A-Za-z0-9_]*)|(.))/y;

export function parse(src: string): Node {
  if (src.length > 500) throw new ExprError('formula too long');
  const toks: (string | number)[] = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < src.length) {
    const m = TOKEN.exec(src);
    if (!m) break;
    if (m[1] !== undefined) toks.push(Number(m[1]));
    else if (m[2] !== undefined) toks.push(m[2]);
    else if (m[3] !== undefined) {
      if (!'+-*/^(),'.includes(m[3])) throw new ExprError(`unexpected “${m[3]}”`);
      toks.push(m[3]);
    }
  }
  let i = 0;
  const peek = () => toks[i];
  const take = (s?: string) => {
    const k = toks[i];
    if (s !== undefined && k !== s) throw new ExprError(`expected “${s}”`);
    i++;
    return k;
  };
  const isName = (k: unknown): k is string => typeof k === 'string' && /^[A-Za-z_]/.test(k);
  let depth = 0;
  function expr(): Node {
    if (++depth > 50) throw new ExprError('formula nested too deeply');
    let n = term();
    while (peek() === '+' || peek() === '-') {
      const op = take() as '+' | '-';
      n = { t: 'bin', op, a: n, b: term() };
    }
    depth--;
    return n;
  }
  function term(): Node {
    let n = unary();
    while (peek() === '*' || peek() === '/') {
      const op = take() as '*' | '/';
      n = { t: 'bin', op, a: n, b: unary() };
    }
    return n;
  }
  function unary(): Node {
    if (peek() === '-') {
      take();
      return { t: 'neg', a: unary() };
    }
    return power();
  }
  function power(): Node {
    const a = atom();
    if (peek() === '^') {
      take();
      return { t: 'bin', op: '^', a, b: unary() };
    }
    return a;
  }
  function atom(): Node {
    const k = peek();
    if (typeof k === 'number') {
      take();
      return { t: 'num', v: k };
    }
    if (k === '(') {
      take();
      const n = expr();
      take(')');
      return n;
    }
    if (isName(k)) {
      take();
      if (peek() === '(') {
        if (!(k in FNS)) throw new ExprError(`unknown function “${k}”`);
        take();
        const args = [expr()];
        while (peek() === ',') {
          take();
          args.push(expr());
        }
        take(')');
        const [lo, hi] = ARITY[k as FnName];
        if (args.length < lo || args.length > hi) throw new ExprError(`${k}() takes ${lo === hi ? lo : `${lo}–${hi}`} argument(s)`);
        return { t: 'call', fn: k as FnName, args };
      }
      return { t: 'var', name: k };
    }
    throw new ExprError(k === undefined ? 'unexpected end of formula' : `unexpected “${String(k)}”`);
  }
  const n = expr();
  if (i !== toks.length) throw new ExprError(`unexpected “${String(toks[i])}”`);
  return n;
}

/** Names a formula reads (for validating an assembly against its declared inputs). */
export function variables(n: Node, out = new Set<string>()): Set<string> {
  switch (n.t) {
    case 'var':
      out.add(n.name);
      break;
    case 'neg':
      variables(n.a, out);
      break;
    case 'bin':
      variables(n.a, out);
      variables(n.b, out);
      break;
    case 'call':
      for (const a of n.args) variables(a, out);
      break;
  }
  return out;
}

export function evaluate(n: Node, vars: Readonly<Record<string, number>>): number {
  switch (n.t) {
    case 'num':
      return n.v;
    case 'var': {
      const v = vars[n.name];
      if (v === undefined || !Object.prototype.hasOwnProperty.call(vars, n.name)) throw new ExprError(`unknown name “${n.name}”`);
      return v;
    }
    case 'neg':
      return -evaluate(n.a, vars);
    case 'bin':
      return binary(n.op, evaluate(n.a, vars), evaluate(n.b, vars));
    case 'call':
      return (FNS[n.fn] as (...x: number[]) => number)(...n.args.map((a) => evaluate(a, vars)));
  }
}

function binary(op: '+' | '-' | '*' | '/' | '^', a: number, b: number): number {
  if (op === '+') return a + b;
  if (op === '-') return a - b;
  if (op === '*') return a * b;
  if (op === '/') {
    if (b === 0) throw new ExprError('division by zero');
    return a / b;
  }
  return a ** b;
}

const compiled = new Map<string, Node>();
/** Parse once per distinct formula text. */
export function compile(src: string): Node {
  let n = compiled.get(src);
  if (!n) {
    n = parse(src);
    if (compiled.size > 5000) compiled.clear();
    compiled.set(src, n);
  }
  return n;
}
