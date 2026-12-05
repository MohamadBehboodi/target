import { describe, expect, it } from 'vitest';
import { evaluateFormulaExpression, validateFormulaExpression } from './formulaEvaluator';

describe('safe formula evaluator (zero eval)', () => {
  it('evaluates arithmetic expressions with operator precedence and variables', () => {
    const res = evaluateFormulaExpression(
      '(sleep_hours / 7.5) * 50 + (workout_pct * 0.5)',
      { sleep_hours: 7.5, workout_pct: 80 },
    );
    expect(res.ok).toBe(true);
    expect(res.value).toBeCloseTo(90, 5);
  });

  it('supports safe math functions and unary operators', () => {
    const res = evaluateFormulaExpression('min(100, round(clamp(score * 1.2, 0, 100))) + abs(-5)', {
      score: 60,
    });
    expect(res.ok).toBe(true);
    expect(res.value).toBe(77);
  });

  it('validates expressions and extracts referenced variables', () => {
    const valid = validateFormulaExpression('(savings / income) * 100', ['savings', 'income']);
    expect(valid.valid).toBe(true);
    expect(valid.variables).toEqual(['savings', 'income']);

    const unknownVar = validateFormulaExpression('(savings / missing_var) * 100', ['savings']);
    expect(unknownVar.valid).toBe(false);
    expect(unknownVar.error).toContain('missing_var');
  });

  it('rejects forbidden identifiers, code injection attempts, and division by zero', () => {
    expect(evaluateFormulaExpression('constructor', { constructor: 1 }).ok).toBe(false);
    expect(evaluateFormulaExpression('__proto__', {}).ok).toBe(false);
    expect(evaluateFormulaExpression('eval(1+1)', {}).ok).toBe(false);
    expect(evaluateFormulaExpression('alert(1)', {}).ok).toBe(false);
    expect(evaluateFormulaExpression('10 / 0', {}).ok).toBe(false);
  });
});
