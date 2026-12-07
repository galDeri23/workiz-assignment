import { describe, expect, it } from 'vitest';
import { CHECK_READS_NEEDED, isCompleteCheck } from './check-parser';
import { createCheckScanSession } from './check-scan-session';

const CHASE = '021000021';
const frame = (routing: string, account = '1234567890') => [
  'PAY TO THE\nORDER OF',
  '1052',
  `⑆${routing}⑆ ${account}⑈ 1052`,
];

describe('createCheckScanSession', () => {
  it('finishes a real check once every field is confirmed', () => {
    const session = createCheckScanSession();
    let step = session.push(frame(CHASE));
    expect(step.inView).toBe(true);
    expect(step.done).toBe(false);
    for (let i = 1; i < CHECK_READS_NEEDED; i++) step = session.push(frame(CHASE));
    expect(step.done).toBe(true);
    expect(isCompleteCheck(step.found)).toBe(true);
  });

  it('also finishes on a routing number that fails the checksum, which the form then rejects', () => {
    const session = createCheckScanSession();
    let step = session.push(frame('789123456'));
    for (let i = 1; i < CHECK_READS_NEEDED; i++) step = session.push(frame('789123456'));
    expect(step.done).toBe(true);
    expect(step.found.routingNumber).toBe('789123456');
    expect(isCompleteCheck(step.found)).toBe(false);
  });

  it('keeps reading while frames disagree', () => {
    const session = createCheckScanSession();
    const reads = ['1234567890', '1234567800', '1234567890', '1234567800'];
    const steps = reads.map((account) => session.push(frame(CHASE, account)));
    expect(steps.at(-1)!.done).toBe(false);
    expect(steps.at(-1)!.found.accountNumber).toBeNull();
  });
});
