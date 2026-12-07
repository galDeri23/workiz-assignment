import { describe, expect, it } from 'vitest';
import { frameToPhotoRect } from './crop';

describe('frameToPhotoRect', () => {
  it('scales the frame when photo and view have the same shape', () => {
    const rect = frameToPhotoRect(
      { frame: { x: 100, y: 200, width: 200, height: 100 }, view: { width: 400, height: 800 } },
      { width: 1200, height: 2400 },
      0,
    );
    expect(rect).toEqual({ x: 300, y: 600, width: 600, height: 300 });
  });

  it('accounts for the part of a wider photo the preview cuts off', () => {
    // A 4:3 photo (3000 × 4000) shown "cover" on a tall 400 × 900 view: scaled to
    // 675 × 900, so 137.5 points are cut off on each side.
    const rect = frameToPhotoRect(
      { frame: { x: 0, y: 0, width: 400, height: 900 }, view: { width: 400, height: 900 } },
      { width: 3000, height: 4000 },
      0,
    );
    expect(rect.x).toBe(611);
    expect(rect.width).toBe(1778);
    expect(rect).toMatchObject({ y: 0, height: 4000 });
  });

  it('adds a margin but never goes past the photo', () => {
    const rect = frameToPhotoRect(
      { frame: { x: 0, y: 0, width: 400, height: 800 }, view: { width: 400, height: 800 } },
      { width: 400, height: 800 },
    );
    expect(rect).toEqual({ x: 0, y: 0, width: 400, height: 800 });
    const inner = frameToPhotoRect(
      { frame: { x: 100, y: 100, width: 200, height: 100 }, view: { width: 400, height: 800 } },
      { width: 400, height: 800 },
      0.1,
    );
    expect(inner).toEqual({ x: 80, y: 90, width: 240, height: 120 });
  });
});
