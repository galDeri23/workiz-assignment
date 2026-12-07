import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router, useIsFocused } from 'expo-router';
import { Camera, Check, Flashlight, FlashlightOff, X } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  EMPTY_SCAN,
  findPrintedCardNumber,
  isScanComplete,
  mergeScans,
  parseCardText,
  type ScannedCard,
  UNVERIFIED_NUMBER_READS,
} from '@/lib/ocr/card-parser';
import { deleteImage } from '@/lib/ocr/files';
import { cardOcrService, type OcrService } from '@/lib/ocr/ocr-service';
import { usePaymentDraft } from '@/lib/payment-draft';
import { colors, radius, sizes, spacing } from '@/theme';
import { Button, Text } from '@/ui';

/** Card proportions (ISO/IEC 7810 ID-1). */
const CARD_RATIO = 85.6 / 53.98;
/** Pause between frames so the camera and OCR don't run flat out. */
const FRAME_GAP_MS = 250;
const SLOW_HINT_AFTER_MS = 12000;

/** Live camera that reads the card front and hands the result back to the card form. */
export default function ScanCardScreen() {
  const [permission, requestPermission] = useCameraPermissions();

  if (!permission) {
    return (
      <View style={[styles.screen, styles.center]}>
        <ActivityIndicator color={colors.text.onDark} />
      </View>
    );
  }
  if (!permission.granted) {
    return (
      <PermissionPrompt canAsk={permission.canAskAgain} onAllow={() => void requestPermission()} />
    );
  }
  return <CardScanner />;
}

function CardScanner() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const focused = useIsFocused();
  const { setScannedCard } = usePaymentDraft();
  const cameraRef = useRef<CameraView>(null);
  const ocr = useMemo(cardOcrService, []);
  const [ready, setReady] = useState(false);
  const [torch, setTorch] = useState(false);
  const [found, setFound] = useState<ScannedCard>(EMPTY_SCAN);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!ready || !focused) return;
    let cancelled = false;
    const slowTimer = setTimeout(() => setSlow(true), SLOW_HINT_AFTER_MS);

    void (async () => {
      let scan = EMPTY_SCAN;
      let framesSinceNumber = 0;
      // A printed number that fails the checksum, and how many frames in a row read it.
      let printed = { number: '', reads: 0 };
      while (!cancelled) {
        try {
          const lines = await readFrame(cameraRef.current, ocr);
          if (cancelled) return;
          if (scan.number) framesSinceNumber++;
          const frame = parseCardText(lines);
          if (!scan.number && !frame.number) {
            const seen = findPrintedCardNumber(lines);
            if (seen)
              printed = { number: seen, reads: seen === printed.number ? printed.reads + 1 : 1 };
            if (printed.reads >= UNVERIFIED_NUMBER_READS) frame.number = printed.number;
          }
          scan = mergeScans(scan, frame);
          setFound(scan);
          if (isScanComplete(scan, framesSinceNumber)) {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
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

  const frameWidth = Math.min(width - spacing.xl * 2, 420);
  const frameHeight = frameWidth / CARD_RATIO;
  const status = found.number
    ? 'Card number found. Reading the rest…'
    : 'Hold the card inside the frame';

  return (
    <View style={styles.screen}>
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torch}
        // No shutter blink: frames are taken every few hundred ms just to read the text.
        animateShutter={false}
        active={focused}
        onCameraReady={() => setReady(true)}
        onMountError={() => setReady(false)}
      />

      <View style={[styles.topBar, { paddingTop: insets.top + spacing.sm }]}>
        <RoundButton label="Close" onPress={() => router.back()}>
          <X size={sizes.icon} color={colors.text.onDark} strokeWidth={sizes.iconStroke} />
        </RoundButton>
        <Text variant="title" color={colors.text.onDark}>
          Scan card
        </Text>
        <RoundButton
          label={torch ? 'Turn off flashlight' : 'Turn on flashlight'}
          onPress={() => setTorch((t) => !t)}
        >
          {torch ? (
            <FlashlightOff
              size={sizes.icon}
              color={colors.text.onDark}
              strokeWidth={sizes.iconStroke}
            />
          ) : (
            <Flashlight
              size={sizes.icon}
              color={colors.text.onDark}
              strokeWidth={sizes.iconStroke}
            />
          )}
        </RoundButton>
      </View>

      <View style={styles.middle} pointerEvents="none">
        <View
          testID="scan-frame"
          style={[
            styles.frame,
            { width: frameWidth, height: frameHeight },
            found.number ? styles.frameFound : null,
          ]}
        />
        <Text
          variant="bodyStrong"
          color={colors.text.onDark}
          style={styles.status}
          accessibilityLiveRegion="polite"
        >
          {status}
        </Text>
        <View style={styles.chips}>
          <FieldChip label="Number" done={!!found.number} />
          <FieldChip label="Expiry" done={!!found.expiry} />
          <FieldChip label="Name" done={!!found.cardholderName} />
        </View>
        {slow && !found.number ? (
          <Text variant="caption" color={colors.text.onDark} style={styles.status}>
            Having trouble? Use good light, avoid glare, or enter the card manually.
          </Text>
        ) : null}
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.lg }]}>
        {ocr.kind === 'mock' ? (
          <Text variant="caption" color={colors.text.onDark} style={styles.status}>
            Demo OCR: the camera is live, the text is sample data.
          </Text>
        ) : null}
        <Text variant="caption" color={colors.text.onDark} style={styles.status}>
          Photos are read on this phone and deleted right away. Enter the CVV yourself.
        </Text>
        <Button
          title="Enter manually"
          variant="outline"
          onPress={() => router.back()}
          testID="scan-manual"
        />
      </View>
    </View>
  );
}

/** Takes one photo, reads it and deletes it: no card image is kept. */
async function readFrame(camera: CameraView | null, ocr: OcrService): Promise<string[]> {
  if (!camera) throw new Error('Camera not ready');
  const photo = await camera.takePictureAsync({ quality: 0.6, shutterSound: false });
  if (!photo) throw new Error('No photo');
  try {
    return await ocr.recognizeText(photo.uri);
  } finally {
    deleteImage(photo.uri);
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function PermissionPrompt({ canAsk, onAllow }: { canAsk: boolean; onAllow: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.screen,
        styles.center,
        styles.permission,
        { paddingTop: insets.top, paddingBottom: insets.bottom + spacing.lg },
      ]}
    >
      <View style={styles.permissionIcon}>
        <Camera size={32} color={colors.text.onDark} strokeWidth={sizes.iconStroke} />
      </View>
      <Text variant="h2" color={colors.text.onDark} style={styles.status}>
        Allow camera access
      </Text>
      <Text color={colors.text.onDark} style={styles.status}>
        {canAsk
          ? 'The camera reads the card number for you. Photos are processed on this phone and deleted right away.'
          : 'Camera access is turned off for this app. Turn it on in Settings to scan cards.'}
      </Text>
      <View style={styles.permissionActions}>
        <Button
          title={canAsk ? 'Allow camera' : 'Open settings'}
          onPress={canAsk ? onAllow : () => void Linking.openSettings()}
          testID="scan-allow"
        />
        <Button
          title="Enter manually"
          variant="outline"
          onPress={() => router.back()}
          testID="scan-manual"
        />
      </View>
    </View>
  );
}

function RoundButton({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.round, pressed && styles.roundPressed]}
    >
      {children}
    </Pressable>
  );
}

function FieldChip({ label, done }: { label: string; done: boolean }) {
  return (
    <View style={[styles.chip, done && styles.chipDone]}>
      {done ? <Check size={14} color={colors.text.primary} strokeWidth={3} /> : null}
      <Text variant="caption" color={done ? colors.text.primary : colors.text.onDark}>
        {label}
      </Text>
    </View>
  );
}

const SCRIM = 'rgba(0, 0, 0, 0.55)';

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  center: { alignItems: 'center', justifyContent: 'center' },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
  },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
  roundPressed: { backgroundColor: 'rgba(0, 0, 0, 0.6)' },
  middle: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.xl,
  },
  frame: {
    borderRadius: radius.card,
    borderWidth: 3,
    borderColor: colors.text.onDark,
    // A huge spread shadow darkens everything outside the frame.
    boxShadow: `0 0 0 2000px ${SCRIM}`,
  },
  frameFound: { borderColor: colors.brand.yellow },
  status: { textAlign: 'center' },
  chips: { flexDirection: 'row', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.6)',
  },
  chipDone: { backgroundColor: colors.brand.yellow, borderColor: colors.brand.yellow },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
  },
  permission: { paddingHorizontal: spacing.xl, gap: spacing.lg },
  permissionIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  permissionActions: { alignSelf: 'stretch', gap: spacing.md, marginTop: spacing.lg },
});
