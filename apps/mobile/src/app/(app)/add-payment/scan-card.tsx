import type { CameraView } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  EMPTY_SCAN,
  findPrintedCardNumber,
  isScanComplete,
  liveCardDigits,
  looksLikeCard,
  mergeScans,
  parseCardText,
  type ScannedCard,
  UNVERIFIED_NUMBER_READS,
  VOTE_FRAMES,
  voteCardNumber,
} from '@/lib/ocr/card-parser';
import { cardOcrService } from '@/lib/ocr/ocr-service';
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

/** Card proportions (ISO/IEC 7810 ID-1). */
const CARD_RATIO = 85.6 / 53.98;
/** Pause between frames so the camera and OCR don't run flat out. */
const FRAME_GAP_MS = 250;
const SLOW_HINT_AFTER_MS = 12000;
/** Keep the green frame and the number on screen for a moment before going back. */
const DONE_PAUSE_MS = 700;

const TYPE_IT: ScannerFallback = { title: 'Enter manually', onPress: () => router.back() };

/** What the last frame showed, for the live preview on the camera. */
interface LiveRead {
  /** Something card-like was in this frame: the frame turns green. */
  inView: boolean;
  digits: string | null;
  expiry: string | null;
  name: string | null;
}
const NOTHING_READ: LiveRead = { inView: false, digits: null, expiry: null, name: null };

/** Live camera that reads the card front and hands the result back to the card form. */
export default function ScanCardScreen() {
  return (
    <CameraGate reason="The camera reads the card number for you." fallback={TYPE_IT}>
      <CardScanner />
    </CameraGate>
  );
}

function CardScanner() {
  const focused = useIsFocused();
  const { setScannedCard } = usePaymentDraft();
  const cameraRef = useRef<CameraView>(null);
  const ocr = useMemo(cardOcrService, []);
  const [ready, setReady] = useState(false);
  const [found, setFound] = useState<ScannedCard>(EMPTY_SCAN);
  const [slow, setSlow] = useState(false);
  const [live, setLive] = useState<LiveRead>(NOTHING_READ);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!ready || !focused) return;
    let cancelled = false;
    const slowTimer = setTimeout(() => setSlow(true), SLOW_HINT_AFTER_MS);

    void (async () => {
      let scan = EMPTY_SCAN;
      let framesSinceNumber = 0;
      // A printed number that fails the checksum, and how many frames in a row read it.
      let printed = { number: '', reads: 0 };
      // Printed numbers from the last few frames, for the digit-by-digit vote.
      let recent: string[] = [];
      while (!cancelled) {
        try {
          const lines = await readFrame(cameraRef.current, ocr);
          if (cancelled) return;
          if (scan.number) framesSinceNumber++;
          const frame = parseCardText(lines);
          setLive({
            inView: looksLikeCard(lines),
            digits: liveCardDigits(lines),
            expiry: frame.expiry,
            name: frame.cardholderName,
          });
          if (!scan.number && !frame.number) {
            const seen = findPrintedCardNumber(lines);
            if (seen) recent = [...recent, seen].slice(-VOTE_FRAMES);
            const voted = voteCardNumber(recent);
            if (voted) frame.number = voted;
            if (seen)
              printed = { number: seen, reads: seen === printed.number ? printed.reads + 1 : 1 };
            if (!frame.number && printed.reads >= UNVERIFIED_NUMBER_READS) {
              frame.number = printed.number;
            }
          }
          scan = mergeScans(scan, frame);
          setFound(scan);
          if (isScanComplete(scan, framesSinceNumber)) {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            setDone(true);
            await sleep(DONE_PAUSE_MS);
            if (cancelled) return;
            setScannedCard(scan);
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
  }, [ready, focused, ocr, setScannedCard]);

  const status = done
    ? 'Got it!'
    : found.number
      ? 'Card number found. Reading the rest…'
      : live.inView
        ? 'Card found. Hold still…'
        : 'Hold the card inside the frame';

  return (
    <LiveScanner
      title="Scan card"
      ratio={CARD_RATIO}
      cameraRef={cameraRef}
      active={focused}
      onReady={setReady}
      green={done || !!found.number || live.inView}
      readout={
        <>
          {/* Confirmed values win; until then show what this frame read, dimmed. */}
          <ReadoutLine
            value={found.number ?? live.digits}
            placeholder="•••• •••• •••• ••••"
            confirmed={!!found.number}
          />
          <ReadoutDetails
            values={[found.expiry ?? live.expiry, found.cardholderName ?? live.name]}
          />
        </>
      }
      status={status}
      chips={[
        { label: 'Number', done: !!found.number },
        { label: 'Expiry', done: !!found.expiry },
        { label: 'Name', done: !!found.cardholderName },
      ]}
      hint={
        slow && !found.number
          ? 'Having trouble? Use good light, avoid glare, or enter the card manually.'
          : null
      }
      note={
        (ocr.kind === 'mock' ? 'Demo OCR: the camera is live, the text is sample data. ' : '') +
        'Photos are read on this phone and deleted right away. Enter the CVV yourself.'
      }
      fallback={TYPE_IT}
    />
  );
}
