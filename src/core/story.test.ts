import { describe, expect, it } from 'vitest';
import { hasAllGarumItems } from './story';

describe('hasAllGarumItems', () => {
  it('ガルム用の 3 つがそろったときだけ true', () => {
    expect(hasAllGarumItems(['pendant', 'book'])).toBe(false);
    expect(hasAllGarumItems(['pendant', 'book', 'water'])).toBe(false);
    expect(hasAllGarumItems(['flag', 'book', 'pendant'])).toBe(true);
  });
});
