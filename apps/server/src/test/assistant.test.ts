import { describe, expect, it } from 'vitest';
import type { ChatModel, LlmMessage, ToolCall } from '../services/assistant';
import { readStream, summarize } from '../services/assistant';
import { PaymentsRepo } from '../services/payments-repo';
import { fakePayment, login, makeApp, redis, type TestApp } from './helpers';

const now = new Date('2026-12-06T12:00:00Z');

/** A scripted model: asks for the given tool calls first, then answers with what it saw. */
function scriptedModel(calls: Omit<ToolCall, 'type'>[]): ChatModel & { seen: LlmMessage[][] } {
  const seen: LlmMessage[][] = [];
  let step = 0;
  return {
    seen,
    async complete(messages, _tools, onDelta) {
      seen.push(structuredClone(messages));
      const call = calls[step++];
      if (call)
        return { role: 'assistant', content: null, tool_calls: [{ ...call, type: 'function' }] };
      const last = messages.at(-1)!;
      const text = `ANSWER ${last.role === 'tool' ? last.content : ''}`;
      // Streams the answer in three pieces, like a model writing it out.
      if (onDelta) for (const piece of text.match(/[\s\S]{1,8}/g) ?? []) onDelta(piece);
      return { role: 'assistant', content: text };
    },
  };
}

async function chat(app: TestApp, token: string, payload: Record<string, unknown>) {
  return app.inject({
    method: 'POST',
    url: '/assistant/chat',
    headers: { authorization: `Bearer ${token}` },
    payload,
  });
}

const ask = (content: string) => ({ messages: [{ role: 'user', content }], tz: 'UTC' });

describe('POST /assistant/chat', () => {
  it('answers from the payments tool, scoped to the dates the model asked for', async () => {
    const repo = new PaymentsRepo(redis);
    await repo.save(
      fakePayment('2026-11-03T10:00:00Z', { amountCents: 12000, customerName: 'Dana' }),
    );
    await repo.save(
      fakePayment('2026-11-20T10:00:00Z', { amountCents: 8050, method: 'check', card: undefined }),
    );
    await repo.save(
      fakePayment('2026-11-21T10:00:00Z', {
        amountCents: 999,
        status: 'failed',
        failureReason: 'Card declined',
      }),
    );
    await repo.save(fakePayment('2026-12-01T10:00:00Z', { amountCents: 50000 })); // outside

    const model = scriptedModel([
      {
        id: 'c1',
        function: {
          name: 'payments_summary',
          arguments: '{"from":"2026-11-01","to":"2026-11-30"}',
        },
      },
    ]);
    const app = await makeApp({ now: () => now, chatModel: model });
    const res = await chat(app, await login(app), ask('How much did I collect last month?'));

    expect(res.statusCode).toBe(200);
    const tool = JSON.parse(res.json().reply.replace('ANSWER ', ''));
    expect(tool.collected).toEqual({ payments: 2, totalUsd: 200.5 });
    expect(tool.failed.payments).toBe(1);
    expect(tool.failed.reasons[0].name).toBe('Card declined');
    expect(tool.topCustomers[0]).toEqual({ name: 'Dana', payments: 1, totalUsd: 120 });

    // The system prompt carries today's date in the requested zone.
    const system = model.seen[0]![0]!;
    expect(system.role).toBe('system');
    expect((system as { content: string }).content).toContain('2026-12-06');
  });

  it('filters individual payments by customer', async () => {
    const repo = new PaymentsRepo(redis);
    await repo.save(fakePayment('2026-12-05T10:00:00Z', { customerName: 'Acme Plumbing' }));
    await repo.save(fakePayment('2026-12-05T11:00:00Z', { customerName: 'Other' }));
    const model = scriptedModel([
      { id: 'c1', function: { name: 'list_payments', arguments: '{"customer":"acme"}' } },
    ]);
    const app = await makeApp({ now: () => now, chatModel: model });
    const res = await chat(app, await login(app), ask('What did Acme pay?'));
    const tool = JSON.parse(res.json().reply.replace('ANSWER ', ''));
    expect(tool.matching).toBe(1);
    expect(tool.payments[0]).toMatchObject({ customer: 'Acme Plumbing', card: 'visa ending 4242' });
  });

  it('never sends more than the last 4 digits of a card to the model', async () => {
    await new PaymentsRepo(redis).save(fakePayment('2026-12-05T10:00:00Z'));
    const model = scriptedModel([
      { id: 'c1', function: { name: 'list_payments', arguments: '{}' } },
    ]);
    const app = await makeApp({ now: () => now, chatModel: model });
    await chat(app, await login(app), ask('Show my payments'));
    const sent = JSON.stringify(model.seen);
    expect(sent).toContain('visa ending 4242');
    expect(sent).not.toMatch(/4242\s?4242/);
  });

  it('returns a plain answer when no tool is needed', async () => {
    const app = await makeApp({ chatModel: scriptedModel([]) });
    const res = await chat(app, await login(app), ask('How do I scan a check?'));
    expect(res.json().reply).toBe('ANSWER');
  });

  it('validates the conversation', async () => {
    const app = await makeApp({ chatModel: scriptedModel([]) });
    const token = await login(app);
    expect((await chat(app, token, { messages: [] })).statusCode).toBe(400);
    const lastFromAssistant = { messages: [{ role: 'assistant', content: 'hi' }] };
    expect((await chat(app, token, lastFromAssistant)).statusCode).toBe(400);
    expect((await chat(app, token, ask('x'.repeat(1001)))).statusCode).toBe(400);
  });

  it('needs a login', async () => {
    const app = await makeApp({ chatModel: scriptedModel([]) });
    const res = await app.inject({ method: 'POST', url: '/assistant/chat', payload: ask('hi') });
    expect(res.statusCode).toBe(401);
  });

  it('answers 503 when no OpenAI key is set', async () => {
    const app = await makeApp();
    const res = await chat(app, await login(app), ask('hi'));
    expect(res.statusCode).toBe(503);
    expect(res.json().error.code).toBe('assistant_unavailable');
  });
});

describe('summarize', () => {
  it('handles no payments', () => {
    expect(summarize([], 'UTC')).toMatchObject({
      attempts: 0,
      collected: { payments: 0, totalUsd: 0 },
      averagePaymentUsd: null,
      successRate: null,
      biggestPayment: null,
    });
  });
});

describe('POST /assistant/transcribe', () => {
  const audio = Buffer.from('fake audio bytes').toString('base64');
  const transcribe = (app: TestApp, token: string, payload: Record<string, unknown>) =>
    app.inject({
      method: 'POST',
      url: '/assistant/transcribe',
      headers: { authorization: `Bearer ${token}` },
      payload,
    });

  it('returns the text of the recording', async () => {
    const got: { bytes: string; format: string }[] = [];
    const app = await makeApp({
      transcriber: {
        async transcribe(bytes, format) {
          got.push({ bytes: bytes.toString(), format });
          return '  How much did I collect today? ';
        },
      },
    });
    const res = await transcribe(app, await login(app), { audio, format: 'm4a' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ text: 'How much did I collect today?' });
    expect(got).toEqual([{ bytes: 'fake audio bytes', format: 'm4a' }]);
  });

  it('says so when nothing was heard', async () => {
    const app = await makeApp({ transcriber: { transcribe: async () => '' } });
    const res = await transcribe(app, await login(app), { audio, format: 'm4a' });
    expect(res.statusCode).toBe(422);
    expect(res.json().error.code).toBe('no_speech');
  });

  it('rejects bad input and unknown formats', async () => {
    const app = await makeApp({ transcriber: { transcribe: async () => 'x' } });
    const token = await login(app);
    expect((await transcribe(app, token, { audio: 'not base64!', format: 'm4a' })).statusCode).toBe(
      400,
    );
    expect((await transcribe(app, token, { audio, format: 'exe' })).statusCode).toBe(400);
  });

  it('answers 503 when no OpenAI key is set', async () => {
    const app = await makeApp();
    const res = await transcribe(app, await login(app), { audio, format: 'm4a' });
    expect(res.statusCode).toBe(503);
  });
});

describe('POST /assistant/chat (streaming)', () => {
  const stream = async (app: TestApp, token: string, payload: Record<string, unknown>) => {
    const res = await app.inject({
      method: 'POST',
      url: '/assistant/chat',
      headers: { authorization: `Bearer ${token}`, accept: 'application/x-ndjson' },
      payload,
    });
    return {
      res,
      events: res.body
        .trim()
        .split('\n')
        .map((l) => JSON.parse(l) as { type: string; [k: string]: unknown }),
    };
  };

  it('sends start, the tool status, the text as it is written, then done', async () => {
    await new PaymentsRepo(redis).save(fakePayment('2026-12-05T10:00:00Z'));
    const model = scriptedModel([{ id: 'c1', function: { name: 'dashboard', arguments: '{}' } }]);
    const app = await makeApp({ now: () => now, chatModel: model });
    const { res, events } = await stream(app, await login(app), ask('Am I on track?'));

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('application/x-ndjson');
    expect(events[0]).toEqual({ type: 'start' });
    expect(events[1]).toEqual({ type: 'status', tool: 'dashboard' });
    const deltas = events.filter((e) => e.type === 'delta');
    expect(deltas.length).toBeGreaterThan(1);
    const done = events.at(-1)!;
    expect(done.type).toBe('done');
    expect(deltas.map((e) => e.text).join('')).toBe(done.reply);
  });

  it('reports a failure as an event once streaming has started', async () => {
    const app = await makeApp({
      chatModel: {
        async complete() {
          throw new Error('boom');
        },
      },
    });
    const { res, events } = await stream(app, await login(app), ask('hi'));
    expect(res.statusCode).toBe(200);
    expect(events.map((e) => e.type)).toEqual(['start', 'error']);
  });

  it('still validates before streaming', async () => {
    const app = await makeApp({ chatModel: scriptedModel([]) });
    const { res } = await stream(app, await login(app), { messages: [] });
    expect(res.statusCode).toBe(400);
  });
});

describe('readStream', () => {
  const sse = (...chunks: string[]) =>
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const c of chunks) controller.enqueue(new TextEncoder().encode(c));
        controller.close();
      },
    });
  const data = (delta: unknown) => `data: ${JSON.stringify({ choices: [{ delta }] })}\n\n`;

  it('passes text on as it arrives, even split mid-line', async () => {
    const pieces: string[] = [];
    const body = data({ content: 'Hel' }) + data({ content: 'lo' }) + 'data: [DONE]\n\n';
    const msg = await readStream(sse(body.slice(0, 20), body.slice(20)), (t) => pieces.push(t));
    expect(pieces).toEqual(['Hel', 'lo']);
    expect(msg).toEqual({ role: 'assistant', content: 'Hello' });
  });

  it('pieces tool calls together from their fragments', async () => {
    const msg = await readStream(
      sse(
        data({
          tool_calls: [{ index: 0, id: 'c1', function: { name: 'list_', arguments: '{"li' } }],
        }),
        data({ tool_calls: [{ index: 0, function: { name: 'payments', arguments: 'mit":3}' } }] }),
        'data: [DONE]\n\n',
      ),
      () => undefined,
    );
    expect(msg.content).toBeNull();
    expect(msg.tool_calls).toEqual([
      { id: 'c1', type: 'function', function: { name: 'list_payments', arguments: '{"limit":3}' } },
    ]);
  });
});
