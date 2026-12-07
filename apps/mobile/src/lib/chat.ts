import { CHAT_HISTORY_MAX, type ChatMessage } from '@workiz/shared';

/** One bubble in the Ask Workiz chat. */
export interface ChatItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  /** A failed request: shown with "Try again", never sent back to the server. */
  error?: boolean;
  /** Asked by voice: the bubble shows the transcript with a mic mark. */
  voice?: boolean;
  /** User messages: on its way → the server has it (or it never got there). */
  status?: 'transcribing' | 'sending' | 'sent' | 'failed';
  /** Assistant messages: still being written. */
  streaming?: boolean;
  /** Assistant messages: what it's doing before the first word ("searching payments"). */
  thinking?: ThinkingKind;
}

/** What the assistant is busy with, for the status words under the typing dots. */
export type ThinkingKind = 'general' | 'data' | 'howto' | 'summary' | 'list' | 'dashboard';

const THINKING_WORDS: Record<ThinkingKind, readonly string[]> = {
  general: ['Thinking…', 'Reading your question…', 'Getting to work…'],
  data: ['Searching your payments…', 'Crunching the numbers…', 'Gathering insights…'],
  howto: ['Checking how the app works…', 'Writing the steps…'],
  summary: [
    'Adding up your payments…',
    'Crunching the numbers…',
    'Finding top customers…',
    'Gathering insights…',
  ],
  list: ['Looking through payments…', 'Finding the right ones…', 'Sorting by date…'],
  dashboard: ['Checking today’s numbers…', 'Comparing with yesterday…', 'Looking at your goal…'],
};

/** Status words for a kind of work, shown one after another while waiting. */
export function thinkingWords(kind: ThinkingKind): readonly string[] {
  return THINKING_WORDS[kind];
}

/** The server's tool name → what to say about it. */
export function thinkingForTool(tool: string): ThinkingKind {
  if (tool === 'payments_summary') return 'summary';
  if (tool === 'list_payments') return 'list';
  if (tool === 'dashboard') return 'dashboard';
  return 'data';
}

/**
 * A first guess at the work before the server says, so the right words show at once:
 * numbers and customers → data, "how do I…" → app help. English and Hebrew.
 */
export function classifyQuestion(text: string): ThinkingKind {
  const t = text.toLowerCase();
  if (/\bhow (do|can|to)\b|\bwhere\b|איך|איפה/.test(t)) return 'howto';
  if (
    /how (much|many)|total|collect|paid|earn|revenue|customer|fail|declin|busiest|goal|today|week|month|average|top|\$|כמה|סה"כ|לקוח|תשלומ|נכשל|היום|שבוע|חודש|יעד|הכנסות/.test(
      t,
    )
  ) {
    return 'data';
  }
  return 'general';
}

/** One event from POST /assistant/chat when streaming (server ChatEvent). */
export type ChatStreamEvent =
  | { type: 'start' }
  | { type: 'status'; tool: string }
  | { type: 'delta'; text: string }
  | { type: 'reset' }
  | { type: 'done'; reply: string }
  | { type: 'error'; message: string };

/** Splits streamed NDJSON into whole events; `rest` is a partial line to keep. */
export function parseNdjson(buffer: string): { events: ChatStreamEvent[]; rest: string } {
  const lines = buffer.split('\n');
  const rest = lines.pop() ?? '';
  const events: ChatStreamEvent[] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      events.push(JSON.parse(line) as ChatStreamEvent);
    } catch {
      // A broken line is skipped; the final `done` carries the whole reply anyway.
    }
  }
  return { events, rest };
}

/**
 * The typing effect: how many characters to show next frame. Steady when close,
 * faster when far behind (a long answer arrived at once), so the text never lags
 * more than about half a second behind the stream.
 */
export function nextRevealLength(shown: number, target: number): number {
  if (shown >= target) return target;
  const behind = target - shown;
  return Math.min(target, shown + Math.max(1, Math.ceil(behind / 12)));
}

/** Ready-made questions shown when the chat opens (and as follow-ups). */
export const CHAT_SUGGESTIONS = [
  'How much did I collect last month?',
  'Am I on track for today’s goal?',
  'Who are my top customers this month?',
  'Why did payments fail this week?',
  'What’s my busiest day and hour?',
  'How do I scan a check?',
] as const;

/** The conversation as the server expects it: no error bubbles, the most recent turns only. */
export function toRequestHistory(items: readonly ChatItem[]): ChatMessage[] {
  const turns = items
    .filter((m) => !m.error && m.content.trim() !== '')
    .map(({ role, content }) => ({ role, content }))
    .slice(-CHAT_HISTORY_MAX);
  // The server wants the conversation to end with the user; drop a dangling answer.
  while (turns.length && turns.at(-1)!.role !== 'user') turns.pop();
  // And to start with the user too, after trimming.
  while (turns.length && turns[0]!.role !== 'user') turns.shift();
  return turns;
}

/** Follow-up suggestions: the ones not asked yet, in order. */
export function nextSuggestions(items: readonly ChatItem[], count = 3): string[] {
  const asked = new Set(items.filter((m) => m.role === 'user').map((m) => m.content));
  return CHAT_SUGGESTIONS.filter((s) => !asked.has(s)).slice(0, count);
}

/** "0:07" */
export function formatClipTime(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Turns metering (dBFS, about -60 silent to 0 loud) into a 0–1 level for the UI. */
export function meterLevel(db: number | undefined): number {
  if (db === undefined || !Number.isFinite(db)) return 0;
  return Math.min(1, Math.max(0, (db + 60) / 60));
}

/** True when the text starts in a right-to-left script (Hebrew, Arabic): align it right. */
export function isRtlText(text: string): boolean {
  const first = /[A-Za-z֐-ࣿ]/.exec(text);
  return !!first && first[0] >= '֐';
}

/** How much of `text` to show: `length`, moved back off half of an emoji. */
export function safeCut(text: string, length: number): string {
  if (length >= text.length) return text;
  const code = text.charCodeAt(length - 1);
  return text.slice(0, code >= 0xd800 && code <= 0xdbff ? length - 1 : length);
}
