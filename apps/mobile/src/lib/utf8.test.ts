import { describe, expect, it } from 'vitest';
import { createUtf8Decoder } from './utf8';

describe('createUtf8Decoder', () => {
  it('joins characters split across chunks (Hebrew, emoji)', () => {
    const bytes = new TextEncoder().encode('שלום $1,250 👍');
    const decode = createUtf8Decoder();
    let text = '';
    for (const b of bytes) text += decode(new Uint8Array([b]));
    expect(text).toBe('שלום $1,250 👍');
  });

  it('works without TextDecoder', () => {
    const original = globalThis.TextDecoder;
    // @ts-expect-error simulate a runtime without TextDecoder
    delete globalThis.TextDecoder;
    try {
      const bytes = new TextEncoder().encode('כמה אספתי? ✓');
      const decode = createUtf8Decoder();
      const text =
        decode(bytes.slice(0, 3)) + decode(bytes.slice(3, 10)) + decode(bytes.slice(10), true);
      expect(text).toBe('כמה אספתי? ✓');
    } finally {
      globalThis.TextDecoder = original;
    }
  });
});
