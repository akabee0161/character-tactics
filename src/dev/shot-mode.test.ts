import { describe, expect, it } from 'vitest';
import { parseShotMode } from './shot-mode';

describe('parseShotMode', () => {
  it('?shot が無ければ null', () => {
    expect(parseShotMode('')).toBeNull();
    expect(parseShotMode('?debug')).toBeNull();
  });
  it('?shot だけなら種は 1', () => {
    expect(parseShotMode('?shot')).toEqual({ seed: 1 });
  });
  it('?shot=42 なら種は 42', () => {
    expect(parseShotMode('?shot=42')).toEqual({ seed: 42 });
  });
  it('種が数でなければ null', () => {
    expect(parseShotMode('?shot=abc')).toBeNull();
  });
  it('ほかの指定と並んでいても読める', () => {
    expect(parseShotMode('?debug&shot=7')).toEqual({ seed: 7 });
  });
});
