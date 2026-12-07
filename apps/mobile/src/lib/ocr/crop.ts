/** A rectangle in pixels (photo) or points (screen). */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

/** Where the scan frame sits on screen, and the size of the camera view around it. */
export interface ScanRegion {
  frame: Rect;
  view: Size;
}

/** Extra room around the frame, so a document held slightly off still fits. */
export const CROP_MARGIN = 0.12;

/**
 * Maps the on-screen scan frame to the matching area of the photo. The preview fills
 * the camera view and is cropped to it ("cover"), and the photo has the preview's
 * aspect ratio, so the same scale and centring apply. Reading only that area keeps
 * other text out (a laptop around a check, other cards) and gives the OCR more pixels
 * per character.
 */
export function frameToPhotoRect(region: ScanRegion, photo: Size, margin = CROP_MARGIN): Rect {
  const { frame, view } = region;
  const scale = Math.max(view.width / photo.width, view.height / photo.height);
  const offsetX = (photo.width * scale - view.width) / 2;
  const offsetY = (photo.height * scale - view.height) / 2;

  const padX = frame.width * margin;
  const padY = frame.height * margin;
  const left = Math.max(0, (frame.x - padX + offsetX) / scale);
  const top = Math.max(0, (frame.y - padY + offsetY) / scale);
  const right = Math.min(photo.width, (frame.x + frame.width + padX + offsetX) / scale);
  const bottom = Math.min(photo.height, (frame.y + frame.height + padY + offsetY) / scale);

  return {
    x: Math.round(left),
    y: Math.round(top),
    width: Math.round(right - left),
    height: Math.round(bottom - top),
  };
}
