import type { CameraView } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  confirmedCheck,
  EMPTY_TALLY,
  isCompleteCheck,
  looksLikeCheck,
  parseCheckText,
  type ScannedCheck,
  tallyCheck,
} from '@/lib/ocr/check-parser';
import { checkOcrService } from '@/lib/ocr/ocr-service';
import { usePaymentDraft } from '@/lib/payment-draft';
import {
  CameraGate,
  LiveScanner,
  readFrame,
  ReadoutDetails,
  ReadoutLine,
  type ScannerFallback,
  sleep,
} from '@/ui';

/** A US personal check is 6 × 2.75 in. */
const CHECK_RATIO = 6 / 2.75;
const FRAME_GAP_MS = 250;
const SLOW_HINT_AFTER_MS = 15000;
const DONE_PAUSE_MS = 700;

const NOTHING: ScannedCheck = { routingNumber: null, accountNumber: null, checkNumber: null };
const GO_BACK: ScannerFallback = { title: 'Back', onPress: () => router.back() };

/**
 * Live camera for checks, like the card scanner: reads the MICR line on every frame
 * and hands the numbers back to the check screen once each field was read the same
 * way in at least two frames. Nothing can be typed (DECISIONS P5).
 */
export default function ScanCheckScreen() {
  return (
    <CameraGate
      reason="The camera reads the numbers along the bottom of the check."
      fallback={GO_BACK}
    >
      <CheckScanner />
    </CameraGate>
  );
}

function CheckScanner() {
  const focused = useIsFocused();
  const { setScannedCheck } = usePaymentDraft();
  const cameraRef = useRef<CameraView>(null);
  const ocr = useMemo(checkOcrService, []);
  const [ready, setReady] = useState(false);
  const [found, setFound] = useState<ScannedCheck>(NOTHING);
  const [live, setLive] = useState<ScannedCheck>(NOTHING);
  const [inView, setInView] = useState(false);
  const [slow, setSlow] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!ready || !focused) return;
    let cancelled = false;
    const slowTimer = setTimeout(() => setSlow(true), SLOW_HINT_AFTER_MS);

    void (async () => {
      let tally = EMPTY_TALLY;
      while (!cancelled) {
        try {
          const lines = await readFrame(cameraRef.current, ocr);
          if (cancelled) return;
          const frame = parseCheckText(lines);
          setLive(frame);
          setInView(looksLikeCheck(lines));
          tally = tallyCheck(tally, frame);
          const scan = confirmedCheck(tally);
          setFound(scan);
          if (isCompleteCheck(scan)) {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            setDone(true);
            await sleep(DONE_PAUSE_MS);
            if (cancelled) return;
            setScannedCheck(scan);
            router.back();
            return;
          }
          await sleep(FRAME_GAP_MS);
        } catch {
          // A frame can fail (camera busy, app backgrounded): just try the next one.
          await sleep(1000);
        }
      }
    })();

    return () => {
      cancelled = true;
      clearTimeout(slowTimer);
    };
  }, [ready, focused, ocr, setScannedCheck]);

  const routing = found.routingNumber ?? live.routingNumber;
  const account = found.accountNumber ?? live.accountNumber;
  const number = found.checkNumber ?? live.checkNumber;
  const anyFound = !!(found.routingNumber || found.accountNumber || found.checkNumber);
  const status = done
    ? 'Got it!'
    : anyFound
      ? 'Reading the numbers… hold still'
      : inView
        ? 'Check found. Hold still…'
        : 'Fit the check inside the frame';

  return (
    <LiveScanner
      title="Scan check"
      ratio={CHECK_RATIO}
      cameraRef={cameraRef}
      active={focused}
      onReady={setReady}
      green={done || inView || anyFound}
      readout={
        <>
          {/* The MICR line as it's being read: ⑆ routing ⑆ account ⑈ check no. */}
          <ReadoutLine
            value={
              routing || account ? `⑆${routing ?? '•••••••••'}⑆ ${account ?? '••••••••'}⑈` : null
            }
            placeholder="⑆•••••••••⑆ ••••••••⑈"
            confirmed={!!found.routingNumber && !!found.accountNumber}
          />
          <ReadoutDetails values={[number ? `Check no. ${number}` : null]} />
        </>
      }
      status={status}
      chips={[
        { label: 'Routing', done: !!found.routingNumber },
        { label: 'Account', done: !!found.accountNumber },
        { label: 'Check no.', done: !!found.checkNumber },
      ]}
      hint={
        slow && !isCompleteCheck(found)
          ? 'Having trouble? Fill the frame with the check, keep the bottom line sharp and avoid shadows. Or go back and use the document scanner.'
          : null
      }
      note={
        (ocr.kind === 'mock' ? 'Demo OCR: the camera is live, the numbers are sample data. ' : '') +
        'Photos are read on this phone and deleted right away.'
      }
      fallback={GO_BACK}
    />
  );
}
