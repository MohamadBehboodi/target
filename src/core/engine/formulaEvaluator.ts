import type { FormulaEvaluationResult, FormulaValidationResult } from '@/core/types/evaluation';

type TokenType = 'NUMBER' | 'IDENT' | 'OP' | 'LPAREN' | 'RPAREN' | 'COMMA' | 'EOF';

interface Token {
  type: TokenType;
  value: string;
  position: number;
}

const FORBIDDEN_IDENTIFIERS = new Set([
  '__proto__',
  'constructor',
  'prototype',
  'window',
  'globalThis',
  'eval',
  'Function',
  'process',
  'document',
]);

const SAFE_FUNCTIONS: Record<string, (...args: number[]) => number> = {
  min: (...args) => {
    if (args.length === 0) throw new Error('min() requires at least 1 argument');
    return Math.min(...args);
  },
  max: (...args) => {
    if (args.length === 0) throw new Error('max() requires at least 1 argument');
    return Math.max(...args);
  },
  abs: (x = 0) => Math.abs(x),
  round: (x = 0) => Math.round(x),
  floor: (x = 0) => Math.floor(x),
  ceil: (x = 0) => Math.ceil(x),
  clamp: (val = 0, low = 0, high = 100) => Math.min(Math.max(val, low), high),
};

function tokenize(expression: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < expression.length) {
    const ch = expression[i];
    if (ch === undefined) break;

    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      const start = i;
      let dotCount = 0;
      while (i < expression.length) {
        const cur = expression[i];
        if (cur === undefined || !/[0-9.]/.test(cur)) break;
        if (cur === '.') dotCount += 1;
        i += 1;
      }
      const raw = expression.slice(start, i);
      if (dotCount > 1 || raw === '.') {
        throw new Error(`Invalid numeric literal "${raw}" at position ${start}`);
      }
      tokens.push({ type: 'NUMBER', value: raw, position: start });
      continue;
    }

    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      while (i < expression.length) {
        const cur = expression[i];
        if (cur === undefined || !/[A-Za-z0-9_]/.test(cur)) break;
        i += 1;
      }
      const ident = expression.slice(start, i);
      if (FORBIDDEN_IDENTIFIERS.has(ident)) {
        throw new Error(`Forbidden identifier "${ident}"`);
      }
      tokens.push({ type: 'IDENT', value: ident, position: start });
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '%' || ch === '^') {
      tokens.push({ type: 'OP', value: ch, position: i });
      i += 1;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'LPAREN', value: ch, position: i });
      i += 1;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'RPAREN', value: ch, position: i });
      i += 1;
      continue;
    }

    if (ch === ',') {
      tokens.push({ type: 'COMMA', value: ch, position: i });
      i += 1;
      continue;
    }

    throw new Error(`Unexpected character "${ch}" at position ${i}`);
  }

  tokens.push({ type: 'EOF', value: '', position: expression.length });
  return tokens;
}

/**
 * Isolated recursive-descent arithmetic parser.
 * Grammar:
 *   expr       -> addSub
 *   addSub     -> mulDiv (('+' | '-') mulDiv)*
 *   mulDiv     -> power (('*' | '/' | '%') power)*
 *   power      -> unary ('^' power)?
 *   unary      -> ('+' | '-') unary | primary
 *   primary    -> NUMBER | IDENT '(' argList ')' | IDENT | '(' expr ')'
 */
class SafeExpressionParser {
  private pos = 0;
  readonly referencedVariables = new Set<string>();

  constructor(
    private readonly tokens: Token[],
    private readonly scope: Record<string, number>,
    private readonly dryRun: boolean,
  ) {}

  private peek(): Token {
    return this.tokens[this.pos] ?? { type: 'EOF', value: '', position: -1 };
  }

  private consume(): Token {
    const token = this.peek();
    this.pos += 1;
    return token;
  }

  parse(): number {
    const result = this.parseAddSub();
    if (this.peek().type !== 'EOF') {
      const unexpected = this.peek();
      throw new Error(`Unexpected token "${unexpected.value}" at position ${unexpected.position}`);
    }
    return result;
  }

  private parseAddSub(): number {
    let left = this.parseMulDiv();
    while (this.peek().type === 'OP' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.consume().value;
      const right = this.parseMulDiv();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  private parseMulDiv(): number {
    let left = this.parsePower();
    while (
      this.peek().type === 'OP' &&
      (this.peek().value === '*' || this.peek().value === '/' || this.peek().value === '%')
    ) {
      const op = this.consume().value;
      const right = this.parsePower();
      if (op === '*') {
        left = left * right;
      } else if (op === '/') {
        if (!this.dryRun && right === 0) {
          throw new Error('Division by zero in formula');
        }
        left = right === 0 ? 0 : left / right;
      } else {
        if (!this.dryRun && right === 0) {
          throw new Error('Modulo by zero in formula');
        }
        left = right === 0 ? 0 : left % right;
      }
    }
    return left;
  }

  private parsePower(): number {
    const base = this.parseUnary();
    if (this.peek().type === 'OP' && this.peek().value === '^') {
      this.consume();
      const exponent = this.parsePower(); // right-associative
      return Math.pow(base, exponent);
    }
    return base;
  }

  private parseUnary(): number {
    if (this.peek().type === 'OP' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.consume().value;
      const operand = this.parseUnary();
      return op === '-' ? -operand : operand;
    }
    return this.parsePrimary();
  }

  private parsePrimary(): number {
    const token = this.peek();

    if (token.type === 'NUMBER') {
      this.consume();
      const num = Number(token.value);
      if (!Number.isFinite(num)) {
        throw new Error(`Invalid number "${token.value}"`);
      }
      return num;
    }

    if (token.type === 'IDENT') {
      this.consume();
      const name = token.value;

      // Function call
      if (this.peek().type === 'LPAREN') {
        const fn = Object.prototype.hasOwnProperty.call(SAFE_FUNCTIONS, name)
          ? SAFE_FUNCTIONS[name]
          : undefined;
        if (!fn) {
          throw new Error(`Unknown or disallowed function "${name}()"`);
        }
        this.consume(); // '('
        const args: number[] = [];
        if (this.peek().type !== 'RPAREN') {
          args.push(this.parseAddSub());
          while (this.peek().type === 'COMMA') {
            this.consume();
            args.push(this.parseAddSub());
          }
        }
        if (this.peek().type !== 'RPAREN') {
          throw new Error(`Expected ")" after arguments to "${name}()"`);
        }
        this.consume(); // ')'
        return fn(...args);
      }

      // Variable lookup
      this.referencedVariables.add(name);
      if (this.dryRun) {
        return 1;
      }
      if (!Object.prototype.hasOwnProperty.call(this.scope, name)) {
        throw new Error(`Unknown variable "${name}"`);
      }
      const val = this.scope[name];
      if (val === undefined || !Number.isFinite(val)) {
        throw new Error(`Non-numeric value for variable "${name}"`);
      }
      return val;
    }

    if (token.type === 'LPAREN') {
      this.consume();
      const inner = this.parseAddSub();
      if (this.peek().type !== 'RPAREN') {
        throw new Error('Missing closing parenthesis ")"');
      }
      this.consume();
      return inner;
    }

    throw new Error(`Unexpected token "${token.value || 'END'}" at position ${token.position}`);
  }
}

export function validateFormulaExpression(
  expression: string,
  allowedVariables?: string[],
): FormulaValidationResult {
  const trimmed = expression.trim();
  if (!trimmed) {
    return { valid: false, variables: [], error: 'Formula expression cannot be empty' };
  }
  try {
    const tokens = tokenize(trimmed);
    const parser = new SafeExpressionParser(tokens, {}, true);
    parser.parse();
    const variables = Array.from(parser.referencedVariables);

    if (allowedVariables) {
      const allowedSet = new Set(allowedVariables);
      const unknown = variables.filter((v) => !allowedSet.has(v));
      if (unknown.length > 0) {
        return {
          valid: false,
          variables,
          error: `Unknown formula variable(s): ${unknown.join(', ')}`,
        };
      }
    }

    return { valid: true, variables };
  } catch (err) {
    return {
      valid: false,
      variables: [],
      error: err instanceof Error ? err.message : 'Invalid formula syntax',
    };
  }
}

export function evaluateFormulaExpression(
  expression: string,
  scope: Record<string, number>,
): FormulaEvaluationResult {
  const trimmed = expression.trim();
  if (!trimmed) {
    return { ok: false, value: 0, error: 'Formula expression cannot be empty' };
  }
  try {
    const tokens = tokenize(trimmed);
    const parser = new SafeExpressionParser(tokens, scope, false);
    const value = parser.parse();
    if (!Number.isFinite(value)) {
      return { ok: false, value: 0, error: 'Formula produced a non-finite result' };
    }
    return { ok: true, value };
  } catch (err) {
    return {
      ok: false,
      value: 0,
      error: err instanceof Error ? err.message : 'Formula evaluation failed',
    };
  }
}
