import { Menu, SquarePen } from 'lucide-react-native';
import { useMemo } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useAssistantChat } from '@/lib/api/assistant';
import { CHAT_SUGGESTIONS, formatClipTime, nextSuggestions } from '@/lib/chat';
import { useDrawer } from '@/lib/drawer';
import { useVoiceRecorder } from '@/lib/voice';
import { colors, spacing } from '@/theme';
import {
  AppHeader,
  AssistantAvatar,
  ChatComposer,
  ChatMessageRow,
  headerIcon,
  Screen,
  SuggestionChip,
  Text,
} from '@/ui';

/**
 * Ask Workiz: ask about the app and your payments in plain words ("how much did I
 * collect last month?"). Answers come from OpenAI on the server, which reads the
 * numbers through read-only tools (DECISIONS B16), and stream in as they're written.
 */
export default function AskWorkizScreen() {
  const { openDrawer } = useDrawer();
  const { items, busy, send, sendVoice, showError, retry, reset } = useAssistantChat();
  const voice = useVoiceRecorder(
    (clip) => void sendVoice(clip),
    (err) => showError(err),
  );

  // Inverted: newest at the bottom, and the list sticks there as answers grow.
  const rows = useMemo(() => [...items].reverse(), [items]);
  const lastUserId = useMemo(() => items.findLast((m) => m.role === 'user')?.id, [items]);
  const followUps = nextSuggestions(items);
  const last = items.at(-1);
  const lastFailed = last?.error === true;
  const canRetry = lastFailed && items.at(-2)?.role === 'user' && !busy;
  const showFollowUps =
    items.length > 0 && !busy && voice.state === 'idle' && !lastFailed && followUps.length > 0;

  return (
    <Screen>
      <AppHeader
        title="Ask Workiz"
        left={{ icon: <Menu {...headerIcon} />, onPress: openDrawer, label: 'Open menu' }}
        right={
          items.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="New chat"
              onPress={reset}
              hitSlop={12}
              testID="chat-new"
            >
              <SquarePen {...headerIcon} />
            </Pressable>
          ) : undefined
        }
      />
      {/* Android draws under the keyboard (edge to edge): this lifts the chat above it. */}
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        {items.length === 0 ? (
          <Welcome onPick={send} />
        ) : (
          <FlatList
            data={rows}
            inverted
            keyExtractor={(row) => row.id}
            contentContainerStyle={styles.messages}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            renderItem={({ item, index }) => (
              <ChatMessageRow
                item={item}
                showStatus={item.id === lastUserId}
                // Only the latest failed answer to a question can be retried.
                onRetry={index === 0 && canRetry ? retry : undefined}
              />
            )}
            testID="chat-list"
          />
        )}
        {showFollowUps ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.followUpsBar}
            contentContainerStyle={styles.followUps}
            keyboardShouldPersistTaps="handled"
          >
            {followUps.map((q) => (
              <SuggestionChip key={q} label={q} onPress={() => send(q)} />
            ))}
          </ScrollView>
        ) : null}
        <ChatComposer onSend={send} disabled={busy} voice={voice} formatTime={formatClipTime} />
      </KeyboardAvoidingView>
    </Screen>
  );
}

function Welcome({ onPick }: { onPick: (question: string) => void }) {
  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={styles.welcome}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      <View style={styles.hero}>
        <AssistantAvatar size={56} />
        <Text variant="h2" style={styles.center}>
          Hi! Ask me about your payments
        </Text>
        <Text color={colors.text.secondary} style={styles.center}>
          Type, or hold the mic and just ask: totals, customers, failed payments, trends, or how
          something in the app works.
        </Text>
      </View>
      <Text variant="overline" color={colors.text.overline}>
        Try asking
      </Text>
      <View style={styles.suggestions}>
        {CHAT_SUGGESTIONS.map((q) => (
          <SuggestionChip key={q} label={q} onPress={() => onPick(q)} />
        ))}
      </View>
      <Text variant="caption" color={colors.text.tertiary} style={styles.note}>
        Answers are written by AI from your payment history, so double-check anything important in
        Payments. Card numbers are never shared, and voice recordings are deleted once they're
        turned into text.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  messages: { padding: spacing.lg, gap: spacing.md },
  followUpsBar: { flexGrow: 0 },
  followUps: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, gap: spacing.sm },
  welcome: { padding: spacing.screen, gap: spacing.lg },
  hero: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg },
  center: { textAlign: 'center' },
  suggestions: { gap: spacing.sm },
  note: { marginTop: spacing.sm },
});
