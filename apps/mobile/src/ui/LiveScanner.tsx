import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { Camera, Check, Flashlight, FlashlightOff, X } from 'lucide-react-native';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { type ReactNode, type RefObject, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { frameToPhotoRect, type ScanRegion } from '@/lib/ocr/crop';
import { deleteImage } from '@/lib/ocr/files';
import type { OcrService } from '@/lib/ocr/ocr-service';
import { colors, fonts, radius, sizes, spacing } from '@/theme';
import { Button } from './Button';
import { Text } from './Text';

/** The way out of a scanner: type the card, or use the system document scanner. */
export interface ScannerFallback {
  title: string;
  onPress: () => void;
}

/**
 * Asks for the camera before showing a scanner. While the permission is unknown it
 * shows a spinner; once denied it explains why and offers Settings or the fallback.
 */
export function CameraGate({
  reason,
  fallback,
  children,
}: {
  /** Why the camera is needed, e.g. "The camera reads the card number for you." */
  reason: string;
  fallback: ScannerFallback;
  children: ReactNode;
}) {
  const [permission, requestPermission] = useCameraPermissions();
  const insets = useSafeAreaInsets();

  if (!permission) {
    return (
      <View style={[styles.screen, styles.center]}>
        <ActivityIndicator color={colors.text.onDark} />
      </View>
    );
  }
  if (permission.granted) return children;

  const canAsk = permission.canAskAgain;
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
      <Text variant="h2" color={colors.text.onDark} style={styles.textCenter}>
        Allow camera access
      </Text>
      <Text color={colors.text.onDark} style={styles.textCenter}>
        {canAsk
          ? `${reason} Photos are processed on this phone and deleted right away.`
          : 'Camera access is turned off for this app. Turn it on in Settings to scan.'}
      </Text>
      <View style={styles.permissionActions}>
        <Button
          title={canAsk ? 'Allow camera' : 'Open settings'}
          onPress={canAsk ? () => void requestPermission() : () => void Linking.openSettings()}
          testID="scan-allow"
        />
        <Button
          title={fallback.title}
          variant="outline"
          onPress={fallback.onPress}
          testID="scan-manual"
        />
      </View>
    </View>
  );
}

/**
 * The live camera screen shared by the card and check scanners: a frame in the
 * document's proportions, soft red until the document is in view and green once it
 * is, what's being read right under it, and chips for each field.
 */
export function LiveScanner({
  title,
  ratio,
  cameraRef,
  active,
  onReady,
  green,
  readout,
  status,
  chips,
  hint,
  note,
  fallback,
  regionRef,
}: {
  title: string;
  /** Width / height of the document. */
  ratio: number;
  cameraRef: RefObject<CameraView | null>;
  active: boolean;
  onReady: (ready: boolean) => void;
  green: boolean;
  readout: ReactNode;
  status: string;
  chips: { label: string; done: boolean }[];
  /** Extra help under the chips, e.g. after a while without a read. */
  hint?: string | null;
  /** Small print above the fallback button. */
  note: string;
  fallback: ScannerFallback;
  /** Filled with where the frame is on screen, so each photo can be cropped to it. */
  regionRef: RefObject<ScanRegion | null>;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [torch, setTorch] = useState(false);
  const frameWidth = Math.min(width - spacing.xl * 2, 420);
  const view = useRef<ScanRegion['view'] | null>(null);
  const frame = useRef<ScanRegion['frame'] | null>(null);
  const publishRegion = () => {
    regionRef.current =
      view.current && frame.current ? { view: view.current, frame: frame.current } : null;
  };

  return (
    <View
      style={styles.screen}
      onLayout={(e) => {
        view.current = e.nativeEvent.layout;
        publishRegion();
      }}
    >
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torch}
        // No shutter blink: frames are taken every few hundred ms just to read the text.
        animateShutter={false}
        active={active}
        onCameraReady={() => onReady(true)}
        onMountError={() => onReady(false)}
      />

      <View style={[styles.topBar, { paddingTop: insets.top + spacing.sm }]}>
        <RoundButton label="Close" onPress={() => router.back()}>
          <X size={sizes.icon} color={colors.text.onDark} strokeWidth={sizes.iconStroke} />
        </RoundButton>
        <Text variant="title" color={colors.text.onDark}>
          {title}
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
          // The middle layer fills the screen, so this position is also on-screen.
          onLayout={(e) => {
            frame.current = e.nativeEvent.layout;
            publishRegion();
          }}
          style={[
            styles.frame,
            { width: frameWidth, height: frameWidth / ratio },
            green ? styles.frameFound : null,
          ]}
        />
        <View style={styles.readout} testID="scan-live">
          {readout}
        </View>
        <Text
          variant="bodyStrong"
          color={colors.text.onDark}
          style={styles.textCenter}
          accessibilityLiveRegion="polite"
        >
          {status}
        </Text>
        <View style={styles.chips}>
          {chips.map((chip) => (
            <FieldChip key={chip.label} {...chip} />
          ))}
        </View>
        {hint ? (
          <Text variant="caption" color={colors.text.onDark} style={styles.textCenter}>
            {hint}
          </Text>
        ) : null}
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Text variant="caption" color={colors.text.onDark} style={styles.textCenter}>
          {note}
        </Text>
        <Button
          title={fallback.title}
          variant="outline"
          onPress={fallback.onPress}
          testID="scan-manual"
        />
      </View>
    </View>
  );
}

/** A big line of what's being read: dimmed until it's confirmed. */
export function ReadoutLine({
  value,
  placeholder,
  confirmed,
}: {
  value: string | null;
  placeholder: string;
  confirmed: boolean;
}) {
  return (
    <Text
      style={[styles.readLine, !confirmed && styles.tentative]}
      color={colors.text.onDark}
      numberOfLines={1}
      adjustsFontSizeToFit
    >
      {value ?? placeholder}
    </Text>
  );
}

/** A small line of extra values (e.g. expiry and name), dimmed. */
export function ReadoutDetails({ values }: { values: (string | null)[] }) {
  return (
    <Text variant="caption" color={colors.text.onDark} style={styles.tentative}>
      {values.filter(Boolean).join('  ·  ') || ' '}
    </Text>
  );
}

/**
 * Takes one photo, crops it to the scan frame, reads it and deletes both images:
 * no image is kept. Without a known frame (not laid out yet) it reads the whole photo.
 */
export async function readFrame(
  camera: CameraView | null,
  ocr: OcrService,
  region: ScanRegion | null,
): Promise<string[]> {
  if (!camera) throw new Error('Camera not ready');
  // High quality: strong JPEG compression blurs embossed and MICR digits.
  const photo = await camera.takePictureAsync({ quality: 0.9, shutterSound: false });
  if (!photo) throw new Error('No photo');
  let cropped: string | null = null;
  try {
    if (region && ocr.kind !== 'mock') {
      const rect = frameToPhotoRect(region, photo);
      const image = await ImageManipulator.manipulate(photo.uri)
        .crop({ originX: rect.x, originY: rect.y, width: rect.width, height: rect.height })
        .renderAsync();
      cropped = (await image.saveAsync({ compress: 0.95, format: SaveFormat.JPEG })).uri;
    }
    return await ocr.recognizeText(cropped ?? photo.uri);
  } finally {
    deleteImage(photo.uri);
    if (cropped) deleteImage(cropped);
  }
}

export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function RoundButton({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress: () => void;
  children: ReactNode;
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

const SCRIM = 'rgba(0, 0, 0, 0.6)';
const FRAME_SEARCHING = 'rgba(244, 94, 68, 0.7)';
const FRAME_FOUND = colors.accent.green;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  center: { alignItems: 'center', justifyContent: 'center' },
  textCenter: { textAlign: 'center' },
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
  // Soft red until the document is in the frame, then green.
  frame: {
    borderRadius: radius.card,
    borderWidth: 3,
    borderColor: FRAME_SEARCHING,
    // A huge spread shadow dims everything outside the frame, so the document stands
    // out and white text stays readable. (A real blur can't capture the camera surface.)
    boxShadow: `0 0 0 2000px ${SCRIM}`,
  },
  frameFound: { borderColor: FRAME_FOUND },
  readout: { alignItems: 'center', gap: 2, alignSelf: 'stretch' },
  readLine: { fontFamily: fonts.semibold, fontSize: 24, lineHeight: 34, letterSpacing: 1.5 },
  tentative: { opacity: 0.65 },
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
