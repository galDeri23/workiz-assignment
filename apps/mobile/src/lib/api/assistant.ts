import type { TranscribeResponse } from '@workiz/shared';
import { fetch as streamingFetch } from 'expo/fetch';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useToken } from '../auth/AuthProvider';
import {
  classifyQuestion,
  parseNdjson,
  thinkingForTool,
  toRequestHistory,
  type ChatItem,
} from '../chat';
import { createUtf8Decoder } from '../utf8';
import type { VoiceClip } from '../voice';
import { ApiRequestError, apiRequest, errorFromResponse, reportUnauthorized } from './client';
import { API_URL } from './config';
import { deviceTimeZone } from './queries';

/** The model may look data up a few times before answering. */
const ASSISTANT_TIMEOUT_MS = 45_000;
/** Long enough to see the message go out before the typing dots appear. */
const MIN_SENDING_MS = 450;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * The Ask Workiz chat. The conversation lives on this screen (nothing is stored).
 * A question shows at once as "Sending…", turns "Sent" when the server has it, then
 * the assistant's bubble types: status words while it looks data up, then the
 * answer streamed word by word (POST /assistant/chat, NDJSON).
 */
export function useAssistantChat() {
  const token = useToken();
  const [items, setItems] = useState<ChatItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const itemsRef = useRef<ChatItem[]>([]);
  const busyRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const nextId = useRef(0);
  const id = () => String(++nextId.current);

  const commit = useCallback((next: (prev: ChatItem[]) => ChatItem[]) => {
    itemsRef.current = next(itemsRef.current);
    setItems(itemsRef.current);
  }, []);
  const patch = useCallback(
    (itemId: string, change: (m: ChatItem) => Partial<ChatItem>) =>
      commit((prev) => prev.map((m) => (m.id === itemId ? { ...m, ...change(m) } : m))),
    [commit],
  );
  const setBusyBoth = (value: boolean) => {
    busyRef.current = value;
    setBusy(value);
  };

  // Leaving the screen for good stops a running answer.
  useEffect(() => () => abortRef.current?.abort(), []);

  /** Asks the server about the conversation ending with the user message `userId`. */
  const ask = useCallback(
    async (userId: string) => {
      setBusyBoth(true);
      const controller = new AbortController();
      abortRef.current = controller;
      const timeout = setTimeout(() => controller.abort('timeout'), ASSISTANT_TIMEOUT_MS);
      const sentAt = Date.now();
      const question = itemsRef.current.find((m) => m.id === userId)?.content ?? '';
      const botId = id();
      let started = false;

      const start = async () => {
        if (started) return;
        started = true;
        await sleep(Math.max(0, MIN_SENDING_MS - (Date.now() - sentAt)));
        patch(userId, () => ({ status: 'sent' }));
        commit((prev) => [
          ...prev,
          {
            id: botId,
            role: 'assistant',
            content: '',
            streaming: true,
            thinking: classifyQuestion(question),
          },
        ]);
      };

      try {
        const res = await streamingFetch(`${API_URL}/assistant/chat`, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            Accept: 'application/x-ndjson',
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            messages: toRequestHistory(itemsRef.current),
            tz: deviceTimeZone(),
          }),
        });
        if (!res.ok) {
          if (res.status === 401) reportUnauthorized();
          throw errorFromResponse(res.status, await res.json().catch(() => null));
        }
        if (!res.body) throw new Error("Ask Workiz didn't answer. Try again.");

        const reader = res.body.getReader();
        const decode = createUtf8Decoder();
        let buffer = '';
        let done = false;
        while (!done) {
          const chunk = await reader.read();
          buffer += chunk.done ? decode(new Uint8Array(), true) : decode(chunk.value);
          const parsed = chunk.done ? parseNdjson(buffer + '\n') : parseNdjson(buffer);
          buffer = parsed.rest;
          for (const event of parsed.events) {
            switch (event.type) {
              case 'start':
                await start();
                break;
              case 'status':
                await start();
                patch(botId, () => ({ thinking: thinkingForTool(event.tool) }));
                break;
              case 'delta':
                await start();
                patch(botId, (m) => ({ content: m.content + event.text }));
                break;
              case 'reset':
                patch(botId, () => ({ content: '' }));
                break;
              case 'done':
                await start();
                patch(botId, () => ({ content: event.reply, streaming: false }));
                done = true;
                break;
              case 'error':
                throw new Error(event.message);
            }
          }
          if (chunk.done) break;
        }
        if (!done) throw new Error('The answer was cut off. Try again.');
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch (err) {
        if (controller.signal.aborted && controller.signal.reason !== 'timeout') return; // reset
        const message =
          controller.signal.reason === 'timeout'
            ? 'Ask Workiz took too long. Try again.'
            : err instanceof ApiRequestError || err instanceof Error
              ? err.message
              : 'Something went wrong. Try again.';
        if (started) {
          // Swap the half-written answer for the error.
          patch(botId, () => ({ content: message, error: true, streaming: false }));
        } else {
          patch(userId, () => ({ status: 'failed' }));
          commit((prev) => [
            ...prev,
            { id: id(), role: 'assistant', content: message, error: true },
          ]);
        }
      } finally {
        clearTimeout(timeout);
        if (abortRef.current === controller) abortRef.current = null;
        setBusyBoth(false);
      }
    },
    [token, commit, patch],
  );

  const send = useCallback(
    (text: string) => {
      const content = text.trim();
      if (!content || busyRef.current) return;
      const userId = id();
      commit((prev) => [...prev, { id: userId, role: 'user', content, status: 'sending' }]);
      void ask(userId);
    },
    [ask, commit],
  );

  /** A problem outside a question (microphone, recording): shown as an assistant bubble. */
  const showError = useCallback(
    (err: Error) => {
      const content = err.message || 'Something went wrong. Try again.';
      commit((prev) => [...prev, { id: id(), role: 'assistant', content, error: true }]);
    },
    [commit],
  );

  /**
   * A recorded question: its bubble shows at once ("Transcribing…"), then the text
   * the server heard, then it's asked like a typed one.
   */
  const sendVoice = useCallback(
    async (clip: VoiceClip) => {
      if (busyRef.current) return;
      setBusyBoth(true);
      setTranscribing(true);
      const userId = id();
      commit((prev) => [
        ...prev,
        { id: userId, role: 'user', content: '', voice: true, status: 'transcribing' },
      ]);
      try {
        const { text } = await apiRequest<TranscribeResponse>('/assistant/transcribe', {
          method: 'POST',
          token,
          body: clip,
          timeoutMs: ASSISTANT_TIMEOUT_MS,
        });
        patch(userId, () => ({ content: text, status: 'sending' }));
        setTranscribing(false);
        await ask(userId);
      } catch (err) {
        commit((prev) => prev.filter((m) => m.id !== userId));
        showError(err instanceof Error ? err : new Error("Couldn't understand the recording."));
        setBusyBoth(false);
      } finally {
        setTranscribing(false);
      }
    },
    [ask, commit, patch, showError, token],
  );

  /** Asks the last question again after a failed answer. */
  const retry = useCallback(() => {
    if (busyRef.current) return;
    const kept = itemsRef.current.filter((m) => !m.error);
    const last = kept.at(-1);
    if (!last || last.role !== 'user') return;
    commit(() => kept.map((m) => (m.id === last.id ? { ...m, status: 'sending' } : m)));
    void ask(last.id);
  }, [ask, commit]);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    commit(() => []);
    setBusyBoth(false);
  }, [commit]);

  return { items, busy, transcribing, send, sendVoice, showError, retry, reset };
}
