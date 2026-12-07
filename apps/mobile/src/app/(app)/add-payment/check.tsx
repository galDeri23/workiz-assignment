import { CameraView } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router, useIsFocused } from 'expo-router';
import { AlertCircle, ChevronLeft, CircleCheck, CircleX, ScanLine } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatCents } from '@/lib/format';
import {
  isCompleteCheck,
  isValidRouting,
  parseCheckText,
  type ScannedCheck,
} from '@/lib/ocr/check-parser';
import { deleteImage } from '@/lib/ocr/files';
import { checkOcrService } from '@/lib/ocr/ocr-service';
import { usePaymentDraft } from '@/lib/payment-draft';
import { colors, radius, sizes, spacing } from '@/theme';
import {
  AppHeader,
  Button,
  Card,
  FormScreen,
  lightHeaderIcon,
  LoadingState,
  Screen,
  Text,
} from '@/ui';

type Phase =
  | { kind: 'idle' }
  | { kind: 'reading' }
  | { kind: 'done'; scan: ScannedCheck }
  | { kind: 'error'; message: string };

/**
 * Check payments are scan-only (DECISIONS P5): the numbers come from the MICR line
 * and can't be typed. If anything is missing or invalid, the only way on is to rescan.
 * The live camera (scan-check) is the default; Google's document scanner is a backup.
 */
export default function CheckScreen() {
  const { draft, update, scannedCheck, setScannedCheck } = usePaymentDraft();
  const focused = useIsFocused();
  const ocr = useMemo(checkOcrService, []);
  const [phase, setPhase] = useState<Phase>(
    draft.check ? { kind: 'done', scan: draft.check } : { kind: 'idle' },
  );

  // Back from the live scanner: show what it read.
  useEffect(() => {
    if (!scannedCheck || !focused) return;
    setPhase({ kind: 'done', scan: scannedCheck });
    setScannedCheck(null);
  }, [scannedCheck, focused, setScannedCheck]);

  const scanLive = () => router.push('/add-payment/scan-check');

  const scanWithDocumentScanner = async () => {
    const hasScanner = CameraView.isDocumentScannerAvailable;
    if (!hasScanner && ocr.kind !== 'mock') {
      setPhase({
        kind: 'error',
        message: "This phone can't open the document scanner (it needs Google Play services).",
      });
      return;
    }
    let pages: string[] = [];
    try {
      if (hasScanner) {
        // The system scanner finds the check's edges, flattens it and lets the user retake.
        const result = await CameraView.scanDocumentAsync({ quality: 1 });
        if (!result?.pages.length) return; // cancelled: keep what's on screen
        pages = result.pages;
      }
      setPhase({ kind: 'reading' });
      const lines = await ocr.recognizeText(pages[0] ?? 'mock://check');
      const scanned = parseCheckText(lines);
      void Haptics.notificationAsync(
        isCompleteCheck(scanned)
          ? Haptics.NotificationFeedbackType.Success
          : Haptics.NotificationFeedbackType.Warning,
      );
      setPhase({ kind: 'done', scan: scanned });
    } catch {
      setPhase({ kind: 'error', message: "Couldn't read the check. Please try again." });
    } finally {
      pages.forEach(deleteImage);
    }
  };

  const complete = phase.kind === 'done' && isCompleteCheck(phase.scan);
  const onContinue = () => {
    if (phase.kind !== 'done' || !isCompleteCheck(phase.scan)) return;
    update({ check: phase.scan });
    router.push('/add-payment/review');
  };

  const documentScannerLink = (
    <Pressable
      accessibilityRole="button"
      onPress={() => void scanWithDocumentScanner()}
      hitSlop={8}
      style={styles.link}
      testID="check-document-scanner"
    >
      <Text color={colors.text.link} style={styles.center}>
        Or use the document scanner
      </Text>
    </Pressable>
  );

  const footer =
    phase.kind === 'done' ? (
      <View style={styles.actions}>
        <Button
          title="Continue"
          onPress={onContinue}
          disabled={!complete}
          testID="check-continue"
        />
        <Button
          title="Rescan"
          variant="outline"
          icon={<ScanLine size={sizes.iconSmall} color={colors.text.primary} strokeWidth={2} />}
          onPress={scanLive}
          testID="check-rescan"
        />
        {documentScannerLink}
      </View>
    ) : (
      <View style={styles.actions}>
        <Button
          title="Scan check"
          icon={<ScanLine size={sizes.iconSmall} color={colors.text.primary} strokeWidth={2} />}
          onPress={scanLive}
          loading={phase.kind === 'reading'}
          testID="check-scan"
        />
        {documentScannerLink}
      </View>
    );

  return (
    <Screen white>
      <AppHeader
        variant="light"
        title="Check"
        left={{
          icon: <ChevronLeft {...lightHeaderIcon} />,
          onPress: () => router.back(),
          label: 'Back',
        }}
      />
      <FormScreen footer={footer}>
        <View style={styles.summary}>
          <Text color={colors.text.secondary}>{draft.customerName}</Text>
          <Text variant="bodyStrong" numeric>
            {draft.amountCents ? formatCents(draft.amountCents) : ''}
          </Text>
        </View>

        {phase.kind === 'idle' ? <ScanIntro /> : null}
        {phase.kind === 'reading' ? <LoadingState label="Reading the check…" /> : null}
        {phase.kind === 'error' ? (
          <View style={styles.errorBox} accessibilityLiveRegion="polite">
            <AlertCircle size={sizes.iconSmall} color={colors.pill.danger.fg} strokeWidth={2} />
            <Text color={colors.text.primary} style={styles.flex}>
              {phase.message}
            </Text>
          </View>
        ) : null}
        {phase.kind === 'done' ? <ScanResult scan={phase.scan} /> : null}

        {ocr.kind === 'mock' ? (
          <Text variant="caption" color={colors.text.tertiary} style={styles.center}>
            Demo OCR: the check numbers are sample data on this device.
          </Text>
        ) : null}
      </FormScreen>
    </Screen>
  );
}

/** A drawing of a check that shows where the scanner reads the numbers. */
function ScanIntro() {
  return (
    <View style={styles.introWrap}>
      <View style={styles.checkArt} accessibilityElementsHidden importantForAccessibility="no">
        <View style={styles.artTop}>
          <View style={[styles.artLine, { width: '40%' }]} />
          <Text variant="caption" color={colors.text.tertiary}>
            1052
          </Text>
        </View>
        <View style={[styles.artLine, { width: '70%' }]} />
        <View style={[styles.artLine, { width: '55%' }]} />
        <View style={styles.micr}>
          <Text variant="caption" color={colors.text.primary} numeric>
            ⑆ routing ⑆ account ⑈ check no.
          </Text>
        </View>
      </View>
      <Text variant="bodyStrong" style={styles.center}>
        Scan the front of the check
      </Text>
      <Text color={colors.text.secondary} style={styles.center}>
        Lay it flat in good light and fit it inside the frame. The numbers along the bottom edge are
        read automatically; they can't be typed in.
      </Text>
    </View>
  );
}

function ScanResult({ scan }: { scan: ScannedCheck }) {
  const complete = isCompleteCheck(scan);
  const badRouting = scan.routingNumber !== null && !isValidRouting(scan.routingNumber);
  return (
    <View style={styles.result}>
      <Card>
        <Field
          label="Routing number"
          value={scan.routingNumber}
          invalid={badRouting}
          testID="check-routing"
        />
        <Field label="Account number" value={scan.accountNumber} testID="check-account" />
        <Field label="Check number" value={scan.checkNumber} testID="check-number" last />
      </Card>
      {complete ? (
        <Text variant="caption" color={colors.text.secondary}>
          Compare these with the check. If anything looks wrong, rescan it.
        </Text>
      ) : (
        <View style={styles.errorBox} accessibilityLiveRegion="polite" testID="check-incomplete">
          <AlertCircle size={sizes.iconSmall} color={colors.pill.danger.fg} strokeWidth={2} />
          <Text color={colors.text.primary} style={styles.flex}>
            {badRouting
              ? `${scan.routingNumber} isn't a valid US routing number (it fails the bank checksum). Sample checks often print made-up numbers; rescan a real check.`
              : "Some numbers couldn't be read. Rescan with the check flat, in good light, and the bottom line sharp."}
          </Text>
        </View>
      )}
    </View>
  );
}

function Field({
  label,
  value,
  invalid = false,
  testID,
  last,
}: {
  label: string;
  value: string | null;
  /** Read, but fails validation: shown in red so the user sees what was read. */
  invalid?: boolean;
  testID: string;
  last?: boolean;
}) {
  const ok = !!value && !invalid;
  const Icon = ok ? CircleCheck : CircleX;
  return (
    <View style={[styles.field, !last && styles.divider]} testID={testID}>
      <Icon
        size={sizes.iconSmall}
        color={ok ? colors.pill.success.fg : colors.pill.danger.fg}
        strokeWidth={2}
      />
      <Text color={colors.text.secondary} style={styles.flex}>
        {label}
      </Text>
      <Text
        variant="bodyStrong"
        numeric
        color={ok ? colors.text.primary : colors.pill.danger.fg}
        accessibilityLabel={`${label}: ${value ?? 'not read'}${invalid ? ', not valid' : ''}`}
      >
        {value ?? 'Not read'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { flexDirection: 'row', justifyContent: 'space-between' },
  actions: { gap: spacing.md },
  link: { paddingVertical: spacing.xs },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  introWrap: { gap: spacing.md, paddingTop: spacing.lg },
  checkArt: {
    backgroundColor: colors.bg.card,
    borderRadius: radius.square,
    borderWidth: 1.5,
    borderColor: colors.border.input,
    borderStyle: 'dashed',
    padding: spacing.lg,
    gap: spacing.md,
    aspectRatio: 2.3,
    marginBottom: spacing.md,
  },
  artTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  artLine: { height: 6, borderRadius: 3, backgroundColor: colors.bg.muted },
  micr: {
    marginTop: 'auto',
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.input,
    backgroundColor: colors.brand.yellow,
  },
  result: { gap: spacing.md },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  divider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border.divider,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.pill.danger.bg,
    borderRadius: radius.card,
    padding: spacing.lg,
  },
});
