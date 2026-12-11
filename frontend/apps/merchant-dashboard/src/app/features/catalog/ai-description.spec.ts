import { describe, expect, it } from 'vitest';
import { factLines } from './ai-description';

describe('factLines', () => {
  it('takes one fact per line, without list markers and blanks', () => {
    expect(factLines('- bawełna 100%\n\n • krój regularny \n* pranie 30°C\n')).toEqual(['bawełna 100%', 'krój regularny', 'pranie 30°C']);
  });

  it('keeps at most 40 facts', () => {
    expect(factLines(Array.from({ length: 50 }, (_, i) => `cecha ${i}`).join('\n'))).toHaveLength(40);
  });
});
