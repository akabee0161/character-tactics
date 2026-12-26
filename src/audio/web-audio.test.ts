import { describe, expect, it } from 'vitest';
import { makeTalkSound } from './web-audio';

describe('makeTalkSound', () => {
  it('Web Audio が無い環境でも、例外を外へ出さない', () => {
    const sound = makeTalkSound();
    expect(() => { sound.unlock(); sound.blip('low'); }).not.toThrow();
  });
});
