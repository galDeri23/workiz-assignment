import {
  confirmedCheck,
  EMPTY_TALLY,
  looksLikeCheck,
  parseCheckText,
  type ScannedCheck,
  tallyCheck,
} from './check-parser';

export interface CheckScanStep {
  /** What this frame read, for the live preview. */
  live: ScannedCheck;
  /** Something check-like was in this frame: the frame turns green. */
  inView: boolean;
  /** Fields confirmed so far. */
  found: ScannedCheck;
  done: boolean;
}

/**
 * The check scanner's decisions, frame by frame, without the camera. Pure, so the
 * same logic runs in the app and in tests and benchmarks on recorded OCR output.
 */
export function createCheckScanSession() {
  let tally = EMPTY_TALLY;
  return {
    push(lines: readonly string[]): CheckScanStep {
      const live = parseCheckText(lines);
      tally = tallyCheck(tally, live);
      const found = confirmedCheck(tally);
      // Every field confirmed ends the scan, even a routing number that fails its
      // checksum: the form then shows what was read and why it can't be used.
      const done = !!found.routingNumber && !!found.accountNumber && !!found.checkNumber;
      return { live, inView: looksLikeCheck(lines), found, done };
    },
  };
}
