/**
 * Streaming UTF-8 decoding: bytes can split a character (Hebrew is 2 bytes a letter),
 * so an incomplete tail waits for the next chunk. Uses TextDecoder when the runtime
 * has it, a small decoder otherwise.
 */
export function createUtf8Decoder(): (bytes: Uint8Array, final?: boolean) => string {
  if (typeof TextDecoder !== 'undefined') {
    const decoder = new TextDecoder();
    return (bytes, final = false) => decoder.decode(bytes, { stream: !final });
  }
  let pending: number[] = [];
  return (bytes, final = false) => {
    const all = pending.concat(Array.from(bytes));
    let out = '';
    let i = 0;
    while (i < all.length) {
      const b = all[i]!;
      const size = b < 0x80 ? 1 : b >= 0xf0 ? 4 : b >= 0xe0 ? 3 : b >= 0xc0 ? 2 : 1;
      if (i + size > all.length) break; // wait for the rest of this character
      let code = size === 1 ? b : b & (0xff >> (size + 1));
      for (let k = 1; k < size; k++) code = (code << 6) | (all[i + k]! & 0x3f);
      out += String.fromCodePoint(code);
      i += size;
    }
    pending = final ? [] : all.slice(i);
    return out;
  };
}
