import { CHAT_HISTORY_MAX } from '@workiz/shared';
import { describe, expect, it } from 'vitest';
import {
  isRtlText,
  safeCut,
  CHAT_SUGGESTIONS,
  classifyQuestion,
  formatClipTime,
  nextRevealLength,
  parseNdjson,
  thinkingForTool,
  thinkingWords,
  meterLevel,
  nextSuggestions,
  toRequestHistory,
  type ChatItem,
} from './chat';

const user = (id: string, content = `q${id}`): ChatItem => ({ id, role: 'user', content });
const bot = (id: string, content = `a${id}`): ChatItem => ({ id, role: 'assistant', content });

describe('toRequestHistory', () => {
  it('sends the conversation without ids or error bubbles', () => {
    const items = [user('1'), { ...bot('2'), error: true }, user('3')];
    expect(toRequestHistory(items)).toEqual([
      { role: 'user', content: 'q1' },
      { role: 'user', content: 'q3' },
    ]);
  });

  it('keeps only the most recent turns, starting with a question', () => {
    const items = Array.from({ length: CHAT_HISTORY_MAX + 5 }, (_, i) =>
      i % 2 === 0 ? user(String(i)) : bot(String(i)),
    );
    items.push(user('last'));
    const sent = toRequestHistory(items);
    expect(sent.length).toBeLessThanOrEqual(CHAT_HISTORY_MAX);
    expect(sent[0]!.role).toBe('user');
    expect(sent.at(-1)).toEqual({ role: 'user', content: 'qlast' });
  });

  it('ends with the user', () => {
    expect(toRequestHistory([user('1'), bot('2')])).toEqual([{ role: 'user', content: 'q1' }]);
  });
});

describe('nextSuggestions', () => {
  it('skips questions already asked', () => {
    const items = [user('1', CHAT_SUGGESTIONS[0]), bot('2')];
    expect(nextSuggestions(items)).toEqual(CHAT_SUGGESTIONS.slice(1, 4));
  });
});

describe('formatClipTime', () => {
  it('shows minutes and seconds', () => {
    expect(formatClipTime(0)).toBe('0:00');
    expect(formatClipTime(7_900)).toBe('0:07');
    expect(formatClipTime(60_000)).toBe('1:00');
  });
});

describe('meterLevel', () => {
  it('maps dBFS to 0–1 and clamps', () => {
    expect(meterLevel(undefined)).toBe(0);
    expect(meterLevel(-80)).toBe(0);
    expect(meterLevel(-30)).toBe(0.5);
    expect(meterLevel(3)).toBe(1);
  });
});

describe('classifyQuestion', () => {
  it('spots questions about numbers, in English and Hebrew', () => {
    expect(classifyQuestion('How much did I collect last month?')).toBe('data');
    expect(classifyQuestion('Who are my top customers?')).toBe('data');
    expect(classifyQuestion('כמה תשלומים נכשלו החודש?')).toBe('data');
  });
  it('spots how-to questions', () => {
    expect(classifyQuestion('How do I scan a check?')).toBe('howto');
    expect(classifyQuestion('איך מוסיפים תשלום?')).toBe('howto');
  });
  it('falls back to general', () => {
    expect(classifyQuestion('hello there')).toBe('general');
  });
});

describe('thinking words', () => {
  it('has words for every tool and falls back to data', () => {
    expect(thinkingForTool('payments_summary')).toBe('summary');
    expect(thinkingForTool('list_payments')).toBe('list');
    expect(thinkingForTool('dashboard')).toBe('dashboard');
    expect(thinkingForTool('something_new')).toBe('data');
    for (const kind of ['general', 'data', 'howto', 'summary', 'list', 'dashboard'] as const) {
      expect(thinkingWords(kind).length).toBeGreaterThan(1);
    }
  });
});

describe('parseNdjson', () => {
  it('returns whole lines and keeps the partial one', () => {
    const { events, rest } = parseNdjson('{"type":"start"}\n{"type":"delta","text":"Hi"}\n{"ty');
    expect(events).toEqual([{ type: 'start' }, { type: 'delta', text: 'Hi' }]);
    expect(rest).toBe('{"ty');
  });
  it('skips blank and broken lines', () => {
    expect(parseNdjson('\nnot json\n{"type":"reset"}\n').events).toEqual([{ type: 'reset' }]);
  });
});

describe('nextRevealLength', () => {
  it('reveals at least one character and never passes the target', () => {
    expect(nextRevealLength(0, 5)).toBe(1);
    expect(nextRevealLength(5, 5)).toBe(5);
    expect(nextRevealLength(9, 5)).toBe(5);
  });
  it('catches up faster when far behind', () => {
    expect(nextRevealLength(0, 600)).toBe(50);
    // ~60 frames (1 s) are enough to catch up with a long answer.
    let shown = 0;
    for (let frame = 0; frame < 60; frame++) shown = nextRevealLength(shown, 600);
    expect(shown).toBe(600);
  });
});

describe('isRtlText', () => {
  it('follows the first letter', () => {
    expect(isRtlText('כמה אספתי?')).toBe(true);
    expect(isRtlText('123 שקל')).toBe(true);
    expect(isRtlText('How much? כמה')).toBe(false);
    expect(isRtlText('42')).toBe(false);
  });
});

describe('safeCut', () => {
  it('never splits an emoji', () => {
    expect(safeCut('hi 👋', 4)).toBe('hi ');
    expect(safeCut('hi 👋', 5)).toBe('hi 👋');
    expect(safeCut('abc', 2)).toBe('ab');
  });
});
