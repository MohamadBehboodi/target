import { describe, expect, it } from 'vitest';
import { detectPlatform, parseTimeHHmm } from './platformBridge';

describe('platformBridge utilities', () => {
  it('defaults to web platform in Node/Vitest environment', () => {
    expect(detectPlatform()).toBe('web');
  });

  it('validates and parses HH:mm reminder times strictly', () => {
    expect(parseTimeHHmm('22:00')).toEqual({ hour: 22, minute: 0 });
    expect(parseTimeHHmm('07:35')).toEqual({ hour: 7, minute: 35 });
    expect(parseTimeHHmm('24:00')).toBeNull();
    expect(parseTimeHHmm('9:00')).toBeNull();
    expect(parseTimeHHmm('invalid')).toBeNull();
  });
});
