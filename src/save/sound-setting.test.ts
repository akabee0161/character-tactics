import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../screens/shared/test-app';
import { loadSoundOn, writeSoundOn } from './sound-setting';

describe('音の設定', () => {
  it('既定は「あり」。消すと残り、戻せる', () => {
    const st = memoryStorage();
    expect(loadSoundOn(st)).toBe(true);
    writeSoundOn(st, false);
    expect(loadSoundOn(st)).toBe(false);
    writeSoundOn(st, true);
    expect(loadSoundOn(st)).toBe(true);
  });

  it('読み書きできない保存先でも例外を出さない', () => {
    expect(() => writeSoundOn(memoryStorage(true), false)).not.toThrow();
    const broken = { getItem: () => { throw new Error('読めない'); }, setItem: () => {} };
    expect(loadSoundOn(broken)).toBe(true);
  });
});
