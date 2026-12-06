import { extractTextFromImage, isSupported } from 'expo-text-extractor';

/**
 * Turns a photo into lines of text. Scanning screens depend only on this interface,
 * so the provider can change (DECISIONS M2, M7) without touching them.
 */
export interface OcrService {
  readonly kind: 'mlkit' | 'mock';
  /** Text found in the image, one entry per recognized block or line. */
  recognizeText(imageUri: string): Promise<string[]>;
}

/** On-device Google ML Kit text recognition (Android). Images never leave the phone. */
export const mlKitOcrService: OcrService = {
  kind: 'mlkit',
  recognizeText: (imageUri) => extractTextFromImage(imageUri),
};

/** Sample text for each document, as ML Kit would return it. */
export const MOCK_TEXT = {
  card: ['DEMO BANK', '4242 4242 4242 4242', 'VALID THRU 08/30', 'JANE DOE', 'VISA'],
} as const;

/**
 * Returns fixed sample text after a short delay. Used where ML Kit isn't available
 * (web preview, tests) or when `EXPO_PUBLIC_OCR=mock`. The camera stays real.
 */
export function createMockOcrService(lines: readonly string[], delayMs = 700): OcrService {
  return {
    kind: 'mock',
    recognizeText: () => new Promise((resolve) => setTimeout(() => resolve([...lines]), delayMs)),
  };
}

export function isMockOcr(): boolean {
  return process.env.EXPO_PUBLIC_OCR === 'mock' || !isSupported;
}

/** The OCR provider for card scanning. */
export function cardOcrService(): OcrService {
  return isMockOcr() ? createMockOcrService(MOCK_TEXT.card) : mlKitOcrService;
}
