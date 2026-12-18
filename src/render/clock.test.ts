import { afterEach, describe, expect, it } from 'vitest';
import { nowMs, setClock } from './clock';

describe('clock', () => {
  afterEach(() => setClock(() => performance.now()));
  it('setClock で差した時計の値を返す', () => {
    setClock(() => 500);
    expect(nowMs()).toBe(500);
  });
});
