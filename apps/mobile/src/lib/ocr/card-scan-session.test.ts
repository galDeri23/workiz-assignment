import { describe, expect, it } from 'vitest';
import { createCardScanSession, READS_WITHOUT_CHECKSUM } from './card-scan-session';

// 4242 4242 4242 4242 passes Luhn; 1234 1234 1234 1234 (printed on sample cards) does not.
const front = (number: string, extra: string[] = []) => [
  'VISA',
  number,
  'VALID THRU 12/30',
  'JANE DOE',
  ...extra,
];

describe('createCardScanSession', () => {
  it('takes a Luhn-valid number from a single frame', () => {
    const step = createCardScanSession().push(front('4242 4242 4242 4242'));
    expect(step.found.number).toBe('4242 4242 4242 4242');
    expect(step.live.inView).toBe(true);
  });

  it('finishes once expiry and name were read twice', () => {
    const session = createCardScanSession();
    expect(session.push(front('4242 4242 4242 4242')).done).toBe(false);
    const step = session.push(front('4242 4242 4242 4242'));
    expect(step.done).toBe(true);
    expect(step.found).toEqual({
      number: '4242 4242 4242 4242',
      expiry: '12/30',
      cardholderName: 'JANE DOE',
    });
  });

  it(`needs ${READS_WITHOUT_CHECKSUM} agreeing frames for a number that fails Luhn`, () => {
    const session = createCardScanSession();
    for (let i = 1; i < READS_WITHOUT_CHECKSUM; i++) {
      expect(session.push(front('1234 1234 1234 1234')).found.number).toBeNull();
    }
    expect(session.push(front('1234 1234 1234 1234')).found.number).toBe('1234 1234 1234 1234');
  });

  it('votes digit by digit, so one misread frame is outvoted', () => {
    const session = createCardScanSession();
    session.push(front('1234 1234 1234 1234'));
    session.push(front('1234 1284 1234 1234'));
    session.push(front('1234 1234 1234 1234'));
    const step = session.push(front('1234 1234 1234 1234'));
    expect(step.found.number).toBe('1234 1234 1234 1234');
  });

  it('places partial rows next to groups it already knows', () => {
    const session = createCardScanSession();
    session.push(front('1234 5678 9012 3456'));
    const step = session.push(['9012 3456']);
    expect(step.live.digits).toBe('1234 5678 9012 3456');
  });

  it('shows the groups read so far, the rest as dots', () => {
    const step = createCardScanSession().push(['1234 5678 9012 3456']);
    expect(step.found.number).toBeNull();
    expect(step.live.digits).toBe('1234 5678 9012 3456');
    expect(createCardScanSession().push(['HELLO']).live.digits).toBeNull();
  });
});
