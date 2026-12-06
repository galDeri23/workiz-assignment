import { DateTime, IANAZone } from 'luxon';
import { HttpError } from '../errors';

export function parseTimeZone(value: unknown): string {
  if (value === undefined || value === '') return 'UTC';
  if (typeof value !== 'string' || !IANAZone.isValidZone(value)) {
    throw new HttpError(400, 'validation_error', 'Invalid time zone', { tz: 'Invalid time zone' });
  }
  return value;
}

export function localDate(ms: number, zone: string): string {
  return DateTime.fromMillis(ms, { zone }).toISODate() ?? '';
}
