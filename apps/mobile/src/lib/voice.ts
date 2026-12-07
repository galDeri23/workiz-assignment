import { VOICE_MAX_SECONDS } from '@workiz/shared';
import {
  getRecordingPermissionsAsync,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
  type RecordingOptions,
} from 'expo-audio';
import { File } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { meterLevel } from './chat';

/** Speech only: mono AAC at 64 kbit/s keeps a minute under 500 KB. */
const VOICE_PRESET: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  numberOfChannels: 1,
  bitRate: 64_000,
  isMeteringEnabled: true,
};

/** A finished recording, ready for POST /assistant/transcribe. */
export interface VoiceClip {
  audio: string;
  format: 'm4a';
}

export type VoiceState = 'idle' | 'starting' | 'recording' | 'sending';

export class MicrophoneDeniedError extends Error {
  constructor() {
    super('Microphone access is off. Allow it in Settings to ask by voice.');
  }
}

/** Below this, the mic was tapped rather than held: nothing is sent, a hint shows. */
const MIN_CLIP_MS = 600;
const HINT_MS = 2200;

/**
 * Push-to-talk: `start` on press, `stop` on release sends, `cancel` (slid away)
 * drops it. The audio goes out as base64 and the file is deleted at once:
 * recordings are never kept on the phone. Stops by itself at VOICE_MAX_SECONDS.
 *
 * A release can come before the recorder has started (a quick tap): it's
 * remembered and handled when the start finishes.
 */
export function useVoiceRecorder(onClip: (clip: VoiceClip) => void, onError: (e: Error) => void) {
  const recorder = useAudioRecorder(VOICE_PRESET);
  const status = useAudioRecorderState(recorder, 100);
  const [state, setStateValue] = useState<VoiceState>('idle');
  /** "Hold to talk": shown for a moment after a tap that was too short. */
  const [hint, setHint] = useState(false);
  const stateRef = useRef<VoiceState>('idle');
  const releasedEarly = useRef<'stop' | 'cancel' | null>(null);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const setState = (next: VoiceState) => {
    stateRef.current = next;
    setStateValue(next);
  };
  const showHint = useCallback(() => {
    setHint(true);
    clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setHint(false), HINT_MS);
  }, []);
  useEffect(() => () => clearTimeout(hintTimer.current), []);

  /** Stops the recorder; returns the file's uri if it's long enough to send. */
  const finish = useCallback(async (): Promise<string | null> => {
    const duration = recorder.getStatus().durationMillis;
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
    const uri = recorder.uri;
    if (!uri) return null;
    if (duration < MIN_CLIP_MS) {
      deleteClip(uri);
      return null;
    }
    return uri;
  }, [recorder]);

  const discard = useCallback(async () => {
    const uri = await finish().catch(() => null);
    if (uri) deleteClip(uri);
    setState('idle');
  }, [finish]);

  const send = useCallback(async () => {
    setState('sending');
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const uri = await finish();
      if (!uri) {
        showHint();
        return;
      }
      const audio = await new File(uri).base64();
      deleteClip(uri);
      onClip({ audio, format: 'm4a' });
    } catch {
      onError(new Error("Couldn't save the recording. Try again."));
    } finally {
      setState('idle');
    }
  }, [finish, onClip, onError, showHint]);

  const start = useCallback(async () => {
    if (stateRef.current !== 'idle') return;
    setHint(false);
    releasedEarly.current = null;
    setState('starting');
    try {
      // The first time, the permission dialog takes the press: ask, then let the
      // user hold again rather than record behind the dialog.
      const current = await getRecordingPermissionsAsync();
      if (!current.granted) {
        const asked = current.canAskAgain ? await requestRecordingPermissionsAsync() : current;
        setState('idle');
        if (!asked.granted) onError(new MicrophoneDeniedError());
        else showHint();
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch (e) {
      setState('idle');
      onError(e instanceof Error ? e : new Error("Couldn't start recording."));
      return;
    }
    if (releasedEarly.current) {
      // Let go before the mic was even on: a tap, not a hold.
      await discard();
      showHint();
      return;
    }
    setState('recording');
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }, [recorder, onError, discard, showHint]);

  /** Released: send what was said. */
  const stop = useCallback(() => {
    if (stateRef.current === 'starting') releasedEarly.current = 'stop';
    else if (stateRef.current === 'recording') void send();
  }, [send]);

  /** Slid away (or the screen lost the touch): drop it. */
  const cancel = useCallback(() => {
    if (stateRef.current === 'starting') releasedEarly.current = 'cancel';
    else if (stateRef.current === 'recording') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      void discard();
    }
  }, [discard]);

  // Long enough: send what was said.
  useEffect(() => {
    if (state === 'recording' && status.durationMillis >= VOICE_MAX_SECONDS * 1000) stop();
  }, [state, status.durationMillis, stop]);

  return {
    state,
    hint,
    elapsedMs: state === 'recording' ? status.durationMillis : 0,
    level: state === 'recording' ? meterLevel(status.metering) : 0,
    start,
    stop,
    cancel,
  };
}

export type VoiceRecorder = ReturnType<typeof useVoiceRecorder>;

function deleteClip(uri: string) {
  try {
    new File(uri).delete();
  } catch {
    // Already gone; the OS clears the cache folder too.
  }
}
