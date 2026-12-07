import type { ChatMessage, Payment } from '@workiz/shared';
import { DateTime } from 'luxon';
import { HttpError } from '../errors';
import type { PaymentsRepo } from './payments-repo';
import { computeStats } from './stats';

/*
 * The in-app assistant (DECISIONS B16). The model never sees the database: it asks for
 * data through a few read-only tools, and every number in its answer comes from them.
 * The OpenAI key stays on the server; the app only talks to /assistant/chat.
 */

/** A message in OpenAI's chat format. */
export type LlmMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: ToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };

export interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

interface ToolDef {
  type: 'function';
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

type AssistantMessage = Extract<LlmMessage, { role: 'assistant' }>;

/**
 * One model turn. With `onDelta`, the answer's text is passed on as it is written
 * (streaming). Injectable, so tests run without OpenAI.
 */
export interface ChatModel {
  complete(
    messages: LlmMessage[],
    tools: ToolDef[],
    onDelta?: (text: string) => void,
    signal?: AbortSignal,
  ): Promise<AssistantMessage>;
}

const OPENAI_TIMEOUT_MS = 30_000;

const unavailable = (status?: number) =>
  new HttpError(
    503,
    'assistant_unavailable',
    status === 429
      ? 'Ask Workiz is busy right now. Try again in a minute.'
      : "Ask Workiz didn't answer. Try again.",
  );

export function openAiModel(apiKey: string, model: string, baseUrl: string): ChatModel {
  const url = `${baseUrl.replace(/\/$/, '')}/chat/completions`;
  return {
    async complete(messages, tools, onDelta, signal) {
      const stream = !!onDelta;
      const res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, messages, stream, ...(tools.length ? { tools } : {}) }),
        signal: signal
          ? AbortSignal.any([signal, AbortSignal.timeout(OPENAI_TIMEOUT_MS)])
          : AbortSignal.timeout(OPENAI_TIMEOUT_MS),
      }).catch(() => {
        throw unavailable();
      });
      if (!res.ok || !res.body) throw unavailable(res.status);
      if (!stream) {
        const data = (await res.json()) as { choices: { message?: AssistantMessage }[] };
        const message = data.choices[0]?.message;
        if (!message) throw unavailable();
        return { role: 'assistant', content: message.content, tool_calls: message.tool_calls };
      }
      return readStream(res.body, onDelta);
    },
  };
}

interface StreamChunk {
  choices?: {
    delta?: {
      content?: string | null;
      tool_calls?: {
        index: number;
        id?: string;
        function?: { name?: string; arguments?: string };
      }[];
    };
  }[];
}

/** Reads OpenAI's server-sent events: text goes out as it arrives, tool calls are pieced together. */
export async function readStream(
  body: ReadableStream<Uint8Array>,
  onDelta: (text: string) => void,
): Promise<AssistantMessage> {
  const decoder = new TextDecoder();
  let buffer = '';
  let content = '';
  const calls: ToolCall[] = [];
  const handle = (line: string) => {
    if (!line.startsWith('data:')) return;
    const data = line.slice(5).trim();
    if (!data || data === '[DONE]') return;
    const chunk = JSON.parse(data) as StreamChunk;
    const delta = chunk.choices?.[0]?.delta;
    if (delta?.content) {
      content += delta.content;
      onDelta(delta.content);
    }
    for (const t of delta?.tool_calls ?? []) {
      const call = (calls[t.index] ??= {
        id: '',
        type: 'function',
        function: { name: '', arguments: '' },
      });
      if (t.id) call.id = t.id;
      if (t.function?.name) call.function.name += t.function.name;
      if (t.function?.arguments) call.function.arguments += t.function.arguments;
    }
  };
  for await (const bytes of body) {
    buffer += decoder.decode(bytes, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    lines.forEach(handle);
  }
  handle(buffer);
  const toolCalls = calls.filter(Boolean);
  return {
    role: 'assistant',
    content: content || null,
    ...(toolCalls.length ? { tool_calls: toolCalls } : {}),
  };
}

/** Speech to text. Injectable, so tests run without OpenAI. */
export interface Transcriber {
  transcribe(audio: Buffer, format: string): Promise<string>;
}

const AUDIO_MIME: Record<string, string> = {
  m4a: 'audio/mp4',
  mp4: 'audio/mp4',
  webm: 'audio/webm',
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
};

export function openAiTranscriber(apiKey: string, model: string, baseUrl: string): Transcriber {
  const url = `${baseUrl.replace(/\/$/, '')}/audio/transcriptions`;
  return {
    async transcribe(audio, format) {
      const form = new FormData();
      form.append('model', model);
      form.append(
        'file',
        new Blob([new Uint8Array(audio)], {
          type: AUDIO_MIME[format] ?? 'application/octet-stream',
        }),
        `question.${format}`,
      );
      const res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}` },
        body: form,
        signal: AbortSignal.timeout(OPENAI_TIMEOUT_MS),
      }).catch(() => null);
      if (!res?.ok) {
        throw new HttpError(
          503,
          'assistant_unavailable',
          "Couldn't understand the recording. Try again.",
        );
      }
      const data = (await res.json()) as { text?: string };
      return (data.text ?? '').trim();
    },
  };
}

// ---------- tools ----------

const DATE = { type: 'string', description: 'Local date, YYYY-MM-DD' };

export const TOOLS: ToolDef[] = [
  {
    type: 'function',
    function: {
      name: 'payments_summary',
      description:
        'Totals for payments between two local dates (inclusive): collected amount, counts, ' +
        'failures and reasons, card vs check, average, biggest payment, top customers, busiest ' +
        'weekday and hour. Omit both dates for all time.',
      parameters: {
        type: 'object',
        properties: { from: DATE, to: DATE },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_payments',
      description:
        'Individual payments between two local dates, newest first, optionally filtered. ' +
        'Use for questions about specific payments or customers.',
      parameters: {
        type: 'object',
        properties: {
          from: DATE,
          to: DATE,
          status: { type: 'string', enum: ['succeeded', 'failed'] },
          method: { type: 'string', enum: ['card', 'check'] },
          customer: { type: 'string', description: 'Part of the customer name' },
          limit: { type: 'integer', minimum: 1, maximum: 20 },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'dashboard',
      description:
        'What the Home screen shows: today so far vs yesterday, the last 7 days vs the 7 ' +
        'before, the daily goal, card/check split and success rate.',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
    },
  },
];

/** Dollars as a number (12.5), which models handle more reliably than cents. */
const dollars = (cents: number) => Math.round(cents) / 100;
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** All payments between two local dates (inclusive); no dates = all time. */
async function paymentsBetween(
  repo: PaymentsRepo,
  args: { from?: unknown; to?: unknown },
  zone: string,
  now: Date,
): Promise<{ from: string; to: string; payments: Payment[] }> {
  const parse = (v: unknown) => {
    if (typeof v !== 'string') return null;
    const d = DateTime.fromISO(v, { zone });
    return d.isValid ? d.startOf('day') : null;
  };
  const nowZ = DateTime.fromJSDate(now, { zone });
  const from = parse(args.from) ?? DateTime.fromMillis(0, { zone });
  const to = (parse(args.to) ?? nowZ).endOf('day');
  const payments = await repo.listInRange(from.toMillis(), Math.min(to.toMillis(), now.getTime()));
  return {
    from: args.from ? (from.toISODate() ?? '') : 'all time',
    to: to.toISODate() ?? '',
    payments,
  };
}

function describePayment(p: Payment, zone: string) {
  return {
    when: DateTime.fromISO(p.createdAt, { zone }).toFormat('yyyy-LL-dd HH:mm (ccc)'),
    amountUsd: dollars(p.amountCents),
    customer: p.customerName,
    method: p.method,
    status: p.status,
    ...(p.failureReason ? { failureReason: p.failureReason } : {}),
    ...(p.card ? { card: `${p.card.brand} ending ${p.card.last4}` } : {}),
    ...(p.check ? { checkNumber: p.check.checkNumber } : {}),
  };
}

export function summarize(payments: Payment[], zone: string) {
  const ok = payments.filter((p) => p.status === 'succeeded');
  const failed = payments.filter((p) => p.status === 'failed');
  const sum = (list: Payment[]) => list.reduce((s, p) => s + p.amountCents, 0);
  const total = sum(ok);

  const tally = <K extends string>(list: Payment[], key: (p: Payment) => K) => {
    const out = new Map<K, { count: number; cents: number }>();
    for (const p of list) {
      const k = key(p);
      const cur = out.get(k) ?? { count: 0, cents: 0 };
      out.set(k, { count: cur.count + 1, cents: cur.cents + p.amountCents });
    }
    return [...out.entries()].sort((a, b) => b[1].cents - a[1].cents);
  };
  const local = (p: Payment) => DateTime.fromISO(p.createdAt, { zone });
  const top = (list: [string, { count: number; cents: number }][], n: number) =>
    list.slice(0, n).map(([name, v]) => ({ name, payments: v.count, totalUsd: dollars(v.cents) }));

  const biggest = ok.reduce<Payment | null>(
    (b, p) => (!b || p.amountCents > b.amountCents ? p : b),
    null,
  );
  return {
    attempts: payments.length,
    collected: { payments: ok.length, totalUsd: dollars(total) },
    averagePaymentUsd: ok.length ? dollars(Math.round(total / ok.length)) : null,
    failed: {
      payments: failed.length,
      reasons: top(
        tally(failed, (p) => p.failureReason ?? 'unknown'),
        5,
      ),
    },
    successRate: payments.length ? Math.round((ok.length / payments.length) * 100) + '%' : null,
    byMethod: top(
      tally(ok, (p) => p.method),
      2,
    ),
    biggestPayment: biggest ? describePayment(biggest, zone) : null,
    topCustomers: top(
      tally(ok, (p) => p.customerName),
      5,
    ),
    busiestWeekdays: top(
      tally(ok, (p) => WEEKDAYS[local(p).weekday - 1]!),
      3,
    ),
    busiestHours: top(
      tally(ok, (p) => `${local(p).toFormat('HH')}:00`),
      3,
    ),
  };
}

async function runTool(
  call: ToolCall,
  ctx: { repo: PaymentsRepo; zone: string; now: Date; dailyGoalCents: number },
): Promise<unknown> {
  let args: Record<string, unknown> = {};
  try {
    args = JSON.parse(call.function.arguments || '{}') as Record<string, unknown>;
  } catch {
    return { error: 'Arguments were not valid JSON' };
  }
  switch (call.function.name) {
    case 'payments_summary': {
      const { from, to, payments } = await paymentsBetween(ctx.repo, args, ctx.zone, ctx.now);
      return { from, to, ...summarize(payments, ctx.zone) };
    }
    case 'list_payments': {
      const { from, to, payments } = await paymentsBetween(ctx.repo, args, ctx.zone, ctx.now);
      const name = typeof args.customer === 'string' ? args.customer.toLowerCase() : null;
      const matching = payments
        .filter((p) => !args.status || p.status === args.status)
        .filter((p) => !args.method || p.method === args.method)
        .filter((p) => !name || p.customerName.toLowerCase().includes(name))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const limit = Math.min(Math.max(Number(args.limit) || 10, 1), 20);
      return {
        from,
        to,
        matching: matching.length,
        payments: matching.slice(0, limit).map((p) => describePayment(p, ctx.zone)),
      };
    }
    case 'dashboard': {
      const s = await computeStats(ctx.repo, ctx.now, ctx.zone, ctx.dailyGoalCents);
      return {
        today: {
          collectedUsd: dollars(s.today.collectedCents),
          payments: s.today.count,
          yesterdayBySameTimeUsd: dollars(s.today.previousCollectedCents),
        },
        dailyGoalUsd: dollars(s.dailyGoalCents),
        last7Days: {
          collectedUsd: dollars(s.last7Days.collectedCents),
          payments: s.last7Days.count,
          previous7DaysUsd: dollars(s.last7Days.previousCollectedCents),
        },
        daily: s.daily.map((d) => ({ date: d.date, collectedUsd: dollars(d.collectedCents) })),
        last7DaysByMethodUsd: {
          card: dollars(s.methodSplit.cardCents),
          check: dollars(s.methodSplit.checkCents),
        },
        successRateLast7Days: s.successRate === null ? null : Math.round(s.successRate * 100) + '%',
      };
    }
    default:
      return { error: `Unknown tool ${call.function.name}` };
  }
}

// ---------- conversation ----------

function systemPrompt(zone: string, now: Date): string {
  const today = DateTime.fromJSDate(now, { zone });
  return [
    'You are the assistant inside Workiz Payments, an Android app a field technician uses to ' +
      'collect payments from customers on the job.',
    `Today is ${today.toFormat('cccc, yyyy-LL-dd')}, ${today.toFormat('HH:mm')} in ${zone}. ` +
      'All dates you pass to tools are local dates in this zone. "Last month" means the ' +
      'previous calendar month; "this month" runs from the 1st to today.',
    '',
    'The app:',
    '- Home: today collected vs the daily goal (ring), the last 7 days chart, insights, recent payments.',
    '- Payments tab: reports by day, week, month, any date range or all time; filter by card/check and paid/failed.',
    '- The yellow + button (Add payment): amount, customer, optional tip, then card or check.',
    '- Card: scan it with the camera (number, expiry, name) or type it; the CVV is always typed. ' +
      'Check: scan only, the camera reads routing, account and check number from the bottom line.',
    '- Review, then charge. Network errors are retried safely, so a payment is never charged twice. ' +
      'Declined cards show the reason; the technician can try another card.',
    '',
    'Rules:',
    '- For any number about payments, call a tool. Never guess or invent data.',
    '- Amounts are US dollars; write them like $1,250.00.',
    '- Answer in the language of the question. Be short and friendly: a sentence or two, or a ' +
      'few "• " bullets. Plain text only: no markdown headers, tables or bold.',
    '- When it helps, end with one practical tip based on the data.',
    "- Full card numbers and CVVs are never stored, so you can't see them; say so if asked.",
    "- If a question is not about the app, payments or the technician's business, say briefly what you can help with.",
  ].join('\n');
}

const MAX_TOOL_ROUNDS = 4;

/** What the app shows while the answer is on its way (NDJSON events, one per line). */
export type ChatEvent =
  | { type: 'start' }
  /** The model is looking something up; `tool` tells the app which status words to show. */
  | { type: 'status'; tool: string }
  | { type: 'delta'; text: string }
  /** Text written before a tool call: the app drops it, the real answer follows. */
  | { type: 'reset' }
  | { type: 'done'; reply: string }
  | { type: 'error'; message: string };

const FALLBACK = "Sorry, I couldn't work that out. Try asking another way.";

export async function answer(
  model: ChatModel,
  history: ChatMessage[],
  ctx: { repo: PaymentsRepo; zone: string; now: Date; dailyGoalCents: number },
  onEvent?: (event: ChatEvent) => void,
  signal?: AbortSignal,
): Promise<string> {
  const messages: LlmMessage[] = [
    { role: 'system', content: systemPrompt(ctx.zone, ctx.now) },
    ...history.map((m) => ({ role: m.role, content: m.content }) as LlmMessage),
  ];
  const onDelta = onEvent ? (text: string) => onEvent({ type: 'delta', text }) : undefined;
  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const reply = await model.complete(
      messages,
      round < MAX_TOOL_ROUNDS ? TOOLS : [],
      onDelta,
      signal,
    );
    if (!reply.tool_calls?.length) {
      const text = reply.content?.trim();
      if (text) return text;
      break;
    }
    if (reply.content) onEvent?.({ type: 'reset' });
    messages.push(reply);
    for (const call of reply.tool_calls) {
      onEvent?.({ type: 'status', tool: call.function.name });
      const result = await runTool(call, ctx);
      messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result) });
    }
  }
  onEvent?.({ type: 'reset' });
  onEvent?.({ type: 'delta', text: FALLBACK });
  return FALLBACK;
}
