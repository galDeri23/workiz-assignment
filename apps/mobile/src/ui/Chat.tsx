import {
  ArrowUp,
  Check,
  ChevronLeft,
  Clock3,
  CircleAlert,
  Mic,
  RotateCcw,
  Sparkles,
} from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated as RNAnimated,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type GestureResponderEvent,
} from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';
import {
  isRtlText,
  nextRevealLength,
  safeCut,
  thinkingWords,
  type ChatItem,
  type ThinkingKind,
} from '@/lib/chat';
import { colors, fonts, radius, shadows, spacing } from '@/theme';
import { Text } from './Text';

/*
 * Chat building blocks for Ask Workiz (DESIGN_SYSTEM §5 Chat). The user's bubbles
 * use the header slate, the assistant's are white cards with the yellow brand mark.
 */

const AVATAR = 28;
const BUBBLE_RADIUS = 18;
/** How far left the finger slides before a recording is dropped. */
const CANCEL_SLIDE = 90;
/** Time on each status word while the assistant works. */
const WORD_MS = 1600;

/** The assistant's mark: a Workiz-yellow circle with a sparkle. */
export function AssistantAvatar({ size = AVATAR }: { size?: number }) {
  return (
    <View
      style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Sparkles size={size * 0.55} color={colors.text.primary} strokeWidth={2} />
    </View>
  );
}

/** Text that reads right-to-left when it's Hebrew (the app itself stays LTR). */
function BubbleText({ text, color, tail }: { text: string; color: string; tail?: ReactNode }) {
  const rtl = isRtlText(text);
  return (
    <Text
      color={color}
      selectable
      style={rtl ? styles.rtl : undefined}
      // The whole bubble is one announcement for screen readers.
      accessible={false}
    >
      {text}
      {tail}
    </Text>
  );
}

/** Messages slide up into place as they arrive (inside the inverted list, "down" is up). */
const enter = FadeInDown.duration(260).springify().damping(18);

/** One message: the user's question or the assistant's answer, in whatever state. */
export function ChatMessageRow({
  item,
  showStatus,
  onRetry,
}: {
  item: ChatItem;
  /** The latest question shows "Sending… / Sent / Not sent" under it. */
  showStatus?: boolean;
  onRetry?: () => void;
}) {
  return (
    <Animated.View entering={enter} layout={LinearTransition.duration(180)}>
      {item.role === 'user' ? (
        <UserBubble item={item} showStatus={showStatus} />
      ) : (
        <AssistantBubble item={item} onRetry={onRetry} />
      )}
    </Animated.View>
  );
}

function UserBubble({ item, showStatus }: { item: ChatItem; showStatus?: boolean }) {
  const transcribing = item.status === 'transcribing';
  return (
    <View style={styles.userColumn}>
      <View
        style={[styles.bubble, styles.user]}
        accessible
        accessibilityLabel={transcribing ? 'Voice question, turning it into text' : item.content}
      >
        {item.voice ? (
          <View style={styles.voiceTag}>
            <Mic size={12} color={colors.brand.yellow} strokeWidth={2.5} />
            <Text variant="caption" color={colors.brand.yellow}>
              Voice
            </Text>
          </View>
        ) : null}
        {transcribing ? (
          <View style={styles.transcribing}>
            <TypingDots color={colors.text.onDark} />
            <Text variant="caption" color={colors.text.onDark} style={styles.dim}>
              Transcribing…
            </Text>
          </View>
        ) : (
          <BubbleText text={item.content} color={colors.text.onDark} />
        )}
      </View>
      {showStatus && item.status && item.status !== 'transcribing' ? (
        <DeliveryStatus status={item.status} />
      ) : null}
    </View>
  );
}

function DeliveryStatus({ status }: { status: 'sending' | 'sent' | 'failed' }) {
  const look = {
    sending: { Icon: Clock3, label: 'Sending…', color: colors.text.tertiary },
    sent: { Icon: Check, label: 'Sent', color: colors.pill.success.fg },
    failed: { Icon: CircleAlert, label: 'Not sent', color: colors.pill.danger.fg },
  }[status];
  return (
    <Animated.View
      key={status}
      entering={FadeIn.duration(200)}
      style={styles.status}
      accessibilityLiveRegion="polite"
      testID={`chat-status-${status}`}
    >
      <look.Icon size={12} color={look.color} strokeWidth={2.5} />
      <Text variant="caption" color={look.color}>
        {look.label}
      </Text>
    </Animated.View>
  );
}

/** Answers that have finished typing out: shown whole if the row is drawn again. */
const typedOut = new Set<string>();

function AssistantBubble({ item, onRetry }: { item: ChatItem; onRetry?: () => void }) {
  if (item.error) {
    return (
      <View style={styles.row}>
        <AssistantAvatar />
        <View style={[styles.bubble, styles.assistant, styles.error]}>
          <BubbleText text={item.content} color={colors.pill.danger.fg} />
          {onRetry ? (
            <Pressable
              accessibilityRole="button"
              onPress={onRetry}
              hitSlop={8}
              style={styles.retry}
              testID="chat-retry"
            >
              <RotateCcw size={14} color={colors.text.link} strokeWidth={2} />
              <Text variant="caption" color={colors.text.link} style={styles.retryLabel}>
                Try again
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  }
  if (item.streaming && item.content === '') {
    return <ThinkingBubble kind={item.thinking ?? 'general'} />;
  }
  return <TypedAnswer id={item.id} text={item.content} live={!!item.streaming} />;
}

/**
 * The answer types itself out: it follows the stream as words arrive, catching up
 * faster the further behind it is, with a caret until it's done.
 */
function TypedAnswer({ id, text, live }: { id: string; text: string; live: boolean }) {
  const [shown, setShown] = useState(() => (typedOut.has(id) ? text.length : 0));
  const visible = Math.min(shown, text.length);
  const typing = live || visible < text.length;

  useEffect(() => {
    if (shown > text.length) {
      setShown(text.length); // the server took back a draft
      return;
    }
    if (shown === text.length) {
      if (!live) typedOut.add(id);
      return;
    }
    const frame = requestAnimationFrame(() => setShown((s) => nextRevealLength(s, text.length)));
    return () => cancelAnimationFrame(frame);
  }, [id, shown, text.length, live]);

  return (
    <View style={styles.row}>
      <AssistantAvatar />
      <View
        style={[styles.bubble, styles.assistant]}
        accessible
        accessibilityLabel={typing ? 'Ask Workiz is answering' : text}
        testID={typing ? 'chat-answer-typing' : 'chat-answer'}
      >
        <BubbleText
          text={safeCut(text, visible)}
          color={colors.text.primary}
          tail={
            typing ? (
              <Text color={colors.accent.green} style={styles.caret}>
                {' ▍'}
              </Text>
            ) : null
          }
        />
      </View>
    </View>
  );
}

/**
 * Before the first word: typing dots and words that show the work going on
 * ("Searching your payments…", "Gathering insights…"), changing every moment.
 */
function ThinkingBubble({ kind }: { kind: ThinkingKind }) {
  const words = thinkingWords(kind);
  const [index, setIndex] = useState(0);
  useEffect(() => {
    setIndex(0);
    const timer = setInterval(() => setIndex((i) => i + 1), WORD_MS);
    return () => clearInterval(timer);
  }, [kind]);
  // Holds on the last word rather than starting over.
  const word = words[Math.min(index, words.length - 1)]!;
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={word}
      accessibilityLiveRegion="polite"
      testID="chat-thinking"
    >
      <AssistantAvatar />
      <View style={[styles.bubble, styles.assistant, styles.thinking]}>
        <TypingDots color={colors.text.tertiary} />
        <Animated.View key={word} entering={FadeInDown.duration(240)} style={styles.flexShrink}>
          <Text variant="caption" color={colors.text.secondary} numberOfLines={1}>
            {word}
          </Text>
        </Animated.View>
      </View>
    </View>
  );
}

/** Three dots bouncing in turn. */
function TypingDots({ color }: { color: string }) {
  const dots = useRef([0, 1, 2].map(() => new RNAnimated.Value(0))).current;
  useEffect(() => {
    const loops = dots.map((v, i) =>
      RNAnimated.loop(
        RNAnimated.sequence([
          RNAnimated.delay(i * 150),
          RNAnimated.timing(v, { toValue: 1, duration: 300, useNativeDriver: true }),
          RNAnimated.timing(v, { toValue: 0, duration: 300, useNativeDriver: true }),
          RNAnimated.delay((2 - i) * 150 + 200),
        ]),
      ),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [dots]);
  return (
    <View style={styles.dots}>
      {dots.map((v, i) => (
        <RNAnimated.View
          key={i}
          style={[
            styles.dot,
            { backgroundColor: color },
            {
              opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
              transform: [
                { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) },
              ],
            },
          ]}
        />
      ))}
    </View>
  );
}

/** A ready-made question: tap to send it. */
export function SuggestionChip({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Ask: ${label}`}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.chip, (pressed || disabled) && styles.chipPressed]}
    >
      <Sparkles size={14} color={colors.accent.blue} strokeWidth={2} />
      <Text style={styles.chipLabel} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** What the composer needs from the voice recorder (lib/voice). */
export interface ComposerVoice {
  state: 'idle' | 'starting' | 'recording' | 'sending';
  /** A tap that was too short: show "Hold to talk". */
  hint: boolean;
  elapsedMs: number;
  /** 0–1, how loud the user is speaking right now. */
  level: number;
  start: () => void;
  stop: () => void;
  cancel: () => void;
}

const METER_BARS = 16;

/**
 * The message box, pinned to the bottom of the chat. Empty → a push-to-talk mic:
 * hold to speak, let go to send, slide left to cancel. With text → send.
 */
export function ChatComposer({
  onSend,
  disabled,
  voice,
  formatTime,
}: {
  onSend: (text: string) => void;
  /** An answer is on its way: typing is fine, sending waits. */
  disabled?: boolean;
  voice?: ComposerVoice;
  formatTime?: (ms: number) => string;
}) {
  const [text, setText] = useState('');
  const [slide, setSlide] = useState(0);
  const hasText = text.trim().length > 0;
  const canSend = hasText && !disabled;
  const holding = !!voice && (voice.state === 'starting' || voice.state === 'recording');
  const recording = voice?.state === 'recording';
  const willCancel = slide <= -CANCEL_SLIDE;

  const send = () => {
    if (!canSend) return;
    onSend(text);
    setText('');
  };

  // Push-to-talk: the mic owns the touch from press to release, even if the finger
  // wanders, so the list can't steal it and leave the mic on.
  const micDisabled = !!disabled || voice?.state === 'sending';
  const startX = useRef(0);
  const talk = voice
    ? {
        onStartShouldSetResponder: () => !micDisabled,
        onResponderTerminationRequest: () => false,
        onResponderGrant: (e: GestureResponderEvent) => {
          startX.current = e.nativeEvent.pageX;
          setSlide(0);
          voice.start();
        },
        onResponderMove: (e: GestureResponderEvent) =>
          setSlide(Math.min(0, e.nativeEvent.pageX - startX.current)),
        onResponderRelease: (e: GestureResponderEvent) => {
          const dx = e.nativeEvent.pageX - startX.current;
          setSlide(0);
          if (dx <= -CANCEL_SLIDE) voice.cancel();
          else voice.stop();
        },
        onResponderTerminate: () => {
          setSlide(0);
          voice.cancel();
        },
      }
    : null;

  return (
    <View>
      {voice?.hint ? (
        <Animated.View entering={FadeInDown.duration(200)} style={styles.hint} testID="chat-hint">
          <Text variant="caption" color={colors.text.onDark}>
            Hold the mic to talk, let go to send
          </Text>
        </Animated.View>
      ) : null}
      <View style={styles.composer}>
        {/* The box stays mounted under the recording strip, so the keyboard (and the
            mic under the finger) don't move when recording starts. */}
        <View style={styles.field}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={voice ? 'Ask, or hold the mic…' : 'Ask about your payments…'}
            placeholderTextColor={colors.text.tertiary}
            style={[styles.input, isRtlText(text) && styles.rtl]}
            multiline
            maxLength={1000}
            submitBehavior="submit"
            returnKeyType="send"
            onSubmitEditing={send}
            accessibilityLabel="Message"
            testID="chat-input"
          />
          {holding ? (
            <View
              style={[styles.input, styles.recording, styles.overlay]}
              accessibilityLiveRegion="polite"
              accessibilityLabel="Recording. Let go to send, slide left to cancel."
              testID="chat-recording"
            >
              <RecordingDot active={recording} />
              <Text variant="bodyStrong" numeric style={styles.timer}>
                {(formatTime ?? String)(voice.elapsedMs)}
              </Text>
              <View style={[styles.slideHint, { transform: [{ translateX: slide / 2 }] }]}>
                <ChevronLeft
                  size={14}
                  color={willCancel ? colors.pill.danger.fg : colors.text.tertiary}
                />
                <Text
                  variant="caption"
                  color={willCancel ? colors.pill.danger.fg : colors.text.tertiary}
                  numberOfLines={1}
                >
                  {willCancel ? 'Let go to cancel' : 'Slide to cancel'}
                </Text>
              </View>
              <LevelMeter level={voice.level} />
            </View>
          ) : null}
        </View>
        {voice && !hasText ? (
          <View
            {...talk}
            accessible
            accessibilityRole="button"
            accessibilityLabel="Hold to ask by voice"
            accessibilityState={{ disabled: micDisabled }}
            hitSlop={8}
            style={[
              styles.round,
              styles.send,
              micDisabled && styles.sendDisabled,
              holding && styles.micHeld,
              willCancel && styles.micCancel,
              { transform: [{ translateX: slide / 3 }, { scale: holding ? 1.18 : 1 }] },
            ]}
            testID="chat-mic"
          >
            <Mic
              size={20}
              color={micDisabled ? colors.text.tertiary : colors.text.primary}
              strokeWidth={2.25}
            />
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send"
            accessibilityState={{ disabled: !canSend }}
            onPress={send}
            disabled={!canSend}
            hitSlop={6}
            style={({ pressed }) => [
              styles.round,
              styles.send,
              !canSend && styles.sendDisabled,
              pressed && styles.sendPressed,
            ]}
            testID="chat-send"
          >
            <ArrowUp
              size={20}
              color={canSend ? colors.text.primary : colors.text.tertiary}
              strokeWidth={2.5}
            />
          </Pressable>
        )}
      </View>
    </View>
  );
}

/** A red dot that breathes while the mic is on (grey while it's starting). */
function RecordingDot({ active }: { active: boolean }) {
  const pulse = useRef(new RNAnimated.Value(0)).current;
  useEffect(() => {
    const loop = RNAnimated.loop(
      RNAnimated.sequence([
        RNAnimated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }),
        RNAnimated.timing(pulse, { toValue: 0, duration: 600, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <RNAnimated.View
      style={[
        styles.recDot,
        !active && styles.recDotIdle,
        { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.35] }) },
      ]}
    />
  );
}

/** Bars that scroll left with the voice level: proof the phone is hearing you. */
function LevelMeter({ level }: { level: number }) {
  const [history, setHistory] = useState<number[]>(() => Array(METER_BARS).fill(0));
  useEffect(() => {
    setHistory((h) => [...h.slice(1), level]);
  }, [level]);
  return (
    <View style={styles.meter} accessibilityElementsHidden importantForAccessibility="no">
      {history.map((l, i) => (
        <View key={i} style={[styles.meterBar, { height: 4 + Math.round(l * 18) }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: {
    backgroundColor: colors.brand.yellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, maxWidth: '100%' },
  userColumn: { alignItems: 'flex-end', gap: 4 },
  bubble: {
    maxWidth: '82%',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md - 2,
    borderRadius: BUBBLE_RADIUS,
  },
  user: { backgroundColor: colors.header.bg, borderBottomRightRadius: 4 },
  assistant: { backgroundColor: colors.bg.card, borderBottomLeftRadius: 4, ...shadows.card },
  error: { backgroundColor: colors.pill.danger.bg },
  rtl: { textAlign: 'right', writingDirection: 'rtl' },
  caret: { fontSize: 13 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: spacing.xs },
  transcribing: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 4 },
  dim: { opacity: 0.75 },
  retry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
    alignSelf: 'flex-start',
  },
  retryLabel: { fontFamily: fonts.semibold },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flexShrink: { flexShrink: 1 },
  dots: { flexDirection: 'row', gap: 5, paddingVertical: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 40,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.bg.card,
    borderWidth: 1,
    borderColor: colors.border.divider,
    alignSelf: 'flex-start',
  },
  chipPressed: { opacity: 0.6 },
  chipLabel: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.text.primary },
  hint: {
    alignSelf: 'flex-end',
    marginRight: spacing.lg,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.pill,
    backgroundColor: colors.header.bg,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.bg.card,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border.divider,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    paddingHorizontal: spacing.lg,
    paddingTop: 11,
    paddingBottom: 11,
    borderRadius: 22,
    backgroundColor: colors.bg.page,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text.primary,
    textAlignVertical: 'center',
  },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  send: { backgroundColor: colors.brand.yellow },
  micHeld: { backgroundColor: colors.brand.yellowPressed },
  micCancel: { backgroundColor: colors.pill.danger.bg },
  field: { flex: 1, flexDirection: 'row', alignItems: 'flex-end' },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, maxHeight: undefined },
  recording: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 44,
    overflow: 'hidden',
  },
  recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent.red },
  recDotIdle: { backgroundColor: colors.text.tertiary },
  timer: { minWidth: 40 },
  slideHint: { flexDirection: 'row', alignItems: 'center', gap: 2, flexShrink: 1 },
  meter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 3,
  },
  meterBar: { width: 3, borderRadius: 2, backgroundColor: colors.text.secondary },
  voiceTag: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 2 },
  sendDisabled: { backgroundColor: colors.bg.muted },
  sendPressed: { backgroundColor: colors.brand.yellowPressed },
});
