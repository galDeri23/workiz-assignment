import { File } from 'expo-file-system';

/** Deletes a scanned image as soon as it has been read: card and check images are never kept. */
export function deleteImage(uri: string): void {
  if (!uri.startsWith('file:')) return; // the web preview returns data URLs
  try {
    new File(uri).delete();
  } catch {
    // Already gone; the OS also clears the cache folder.
  }
}
