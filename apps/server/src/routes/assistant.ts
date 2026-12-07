import {
  ChatRequestSchema,
  TranscribeRequestSchema,
  type ChatResponse,
  type TranscribeResponse,
} from '@workiz/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ResolvedDeps } from '../deps';
import { HttpError, parseOrThrow } from '../errors';
import { parseTimeZone } from '../lib/time';
import { answer, openAiModel, openAiTranscriber, type ChatEvent } from '../services/assistant';
import { PaymentsRepo } from '../services/payments-repo';

const NOT_SET_UP = () =>
  new HttpError(503, 'assistant_unavailable', "Ask Workiz isn't set up on this server.");

/** Each request costs an OpenAI call: a person typing or talking never needs more than this. */
const perUser = (max: number) => ({
  rateLimit: {
    max,
    timeWindow: '1 minute',
    keyGenerator: (req: FastifyRequest) => req.user?.sub ?? req.ip,
  },
});

export function assistantRoutes(app: FastifyInstance, deps: ResolvedDeps) {
  const { redis, config, now } = deps;
  const repo = new PaymentsRepo(redis);
  const key = config.OPENAI_API_KEY;
  const model =
    deps.chatModel ?? (key ? openAiModel(key, config.OPENAI_MODEL, config.OPENAI_BASE_URL) : null);
  const transcriber =
    deps.transcriber ??
    (key ? openAiTranscriber(key, config.OPENAI_TRANSCRIBE_MODEL, config.OPENAI_BASE_URL) : null);

  /**
   * POST /assistant/chat: answers questions about the app and the technician's payments.
   * With `Accept: application/x-ndjson` the answer streams as ChatEvent lines (start,
   * status while looking data up, text deltas, done); otherwise one JSON reply.
   */
  app.post('/assistant/chat', { config: perUser(20) }, async (req, reply) => {
    if (!model) throw NOT_SET_UP();
    const body = parseOrThrow(ChatRequestSchema, req.body);
    const ctx = {
      repo,
      zone: parseTimeZone(body.tz),
      now: now(),
      dailyGoalCents: config.DAILY_GOAL_CENTS,
    };

    if (!req.headers.accept?.includes('application/x-ndjson')) {
      const text = await answer(model, body.messages, ctx);
      return { reply: text } satisfies ChatResponse;
    }

    // Stream: from here on errors are events, since the status line is already sent.
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no', // proxies must pass each line on at once
    });
    const send = (event: ChatEvent) => {
      if (!res.writableEnded) res.write(JSON.stringify(event) + '\n');
    };
    // The user left (new chat, closed the app): stop paying for tokens nobody reads.
    const aborted = new AbortController();
    res.on('close', () => aborted.abort());

    send({ type: 'start' });
    try {
      const text = await answer(model, body.messages, ctx, send, aborted.signal);
      send({ type: 'done', reply: text });
    } catch (err) {
      const message =
        err instanceof HttpError ? err.message : "Ask Workiz didn't answer. Try again.";
      if (!(err instanceof HttpError)) req.log.error({ err }, 'assistant stream failed');
      send({ type: 'error', message });
    } finally {
      res.end();
    }
  });

  /**
   * POST /assistant/transcribe: a voice question to text. The audio is passed on to
   * OpenAI and never stored; the app then sends the text like a typed question.
   */
  app.post(
    '/assistant/transcribe',
    { config: perUser(20), bodyLimit: 3 * 1024 * 1024 },
    async (req): Promise<TranscribeResponse> => {
      if (!transcriber) throw NOT_SET_UP();
      const body = parseOrThrow(TranscribeRequestSchema, req.body);
      const text = (
        await transcriber.transcribe(Buffer.from(body.audio, 'base64'), body.format)
      ).trim();
      if (!text) {
        throw new HttpError(
          422,
          'no_speech',
          "I didn't catch that. Try again a bit closer to the phone.",
        );
      }
      return { text };
    },
  );
}
