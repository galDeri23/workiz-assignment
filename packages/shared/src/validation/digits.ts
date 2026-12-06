/** Removes spaces and dashes, which people and OCR insert into long numbers. */
export function stripSeparators(value: string): string {
  return value.replace(/[\s-]/g, '');
}

export function isDigits(value: string): boolean {
  return /^\d+$/.test(value);
}
