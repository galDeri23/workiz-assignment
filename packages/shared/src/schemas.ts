import { z } from 'zod';
import { validateAmountCents } from './money';
import {
  CARD_BRANDS,
  CARD_NUMBER_ERRORS,
  checkCardNumber,
  checkExpiry,
  checkRoutingNumber,
  cvvLength,
  detectCardBrand,
  EXPIRY_ERRORS,
  isValidAccountNumber,
  isValidCardholderName,
  isValidCheckNumber,
  isValidCustomerName,
  normalizeName,
  ROUTING_NUMBER_ERRORS,
  stripSeparators,
} from './validation';

/*
 * One set of schemas for the app's forms and the server's request validation
 * (DECISIONS A2). Inputs are strings as typed or scanned; outputs are normalized.
 */

// ---------- fields ----------

export const AmountCentsSchema = z
  .number({ error: 'Enter an amount' })
  .superRefine((cents, ctx) => {
    const r = validateAmountCents(cents);
    if (!r.ok) ctx.addIssue({ code: 'custom', message: r.error });
  });

export const CustomerNameSchema = z
  .string({ error: 'Enter the customer name' })
  .transform(normalizeName)
  .refine((v) => v.length > 0, { error: 'Enter the customer name' })
  .refine(isValidCustomerName, {
    error: "Name must be 2–60 letters (spaces, ' - . allowed)",
  });

export const CardNumberSchema = z
  .string({ error: CARD_NUMBER_ERRORS.empty })
  .superRefine((v, ctx) => {
    const err = checkCardNumber(v);
    if (err) ctx.addIssue({ code: 'custom', message: CARD_NUMBER_ERRORS[err] });
  })
  .transform(stripSeparators);

export const ExpirySchema = z.string({ error: EXPIRY_ERRORS.empty }).superRefine((v, ctx) => {
  const err = checkExpiry(v);
  if (err) ctx.addIssue({ code: 'custom', message: EXPIRY_ERRORS[err] });
});

export const CardholderNameSchema = z
  .string({ error: 'Enter the name on the card' })
  .transform(normalizeName)
  .refine((v) => v.length > 0, { error: 'Enter the name on the card' })
  .refine(isValidCardholderName, {
    error: "Name on card must be 2–26 Latin letters (spaces, ' - . allowed)",
  });

export const RoutingNumberSchema = z
  .string({ error: ROUTING_NUMBER_ERRORS.empty })
  .superRefine((v, ctx) => {
    const err = checkRoutingNumber(v);
    if (err) ctx.addIssue({ code: 'custom', message: ROUTING_NUMBER_ERRORS[err] });
  })
  .transform(stripSeparators);

export const AccountNumberSchema = z
  .string({ error: 'Account number is missing' })
  .refine(isValidAccountNumber, { error: 'Account number must be 4–17 digits' })
  .transform(stripSeparators);

export const CheckNumberSchema = z
  .string({ error: 'Check number is missing' })
  .refine(isValidCheckNumber, { error: 'Check number must be 1–10 digits' })
  .transform(stripSeparators);

// ---------- payment method details ----------

export const CardDetailsSchema = z
  .object({
    number: CardNumberSchema,
    expiry: ExpirySchema,
    cvv: z.string({ error: 'Enter the CVV' }),
    cardholderName: CardholderNameSchema,
  })
  .superRefine((card, ctx) => {
    const len = cvvLength(detectCardBrand(card.number));
    if (!new RegExp(`^\\d{${len}}$`).test(card.cvv)) {
      ctx.addIssue({ code: 'custom', path: ['cvv'], message: `CVV must be ${len} digits` });
    }
  });
export type CardDetailsInput = z.input<typeof CardDetailsSchema>;
export type CardDetails = z.output<typeof CardDetailsSchema>;

/** Check fields come from the scanner only (DECISIONS P5). */
export const CheckDetailsSchema = z.object({
  routingNumber: RoutingNumberSchema,
  accountNumber: AccountNumberSchema,
  checkNumber: CheckNumberSchema,
});
export type CheckDetailsInput = z.input<typeof CheckDetailsSchema>;
export type CheckDetails = z.output<typeof CheckDetailsSchema>;

// ---------- API: requests ----------

export const PAYMENT_METHODS = ['card', 'check'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = ['succeeded', 'failed'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

const PaymentBase = {
  amountCents: AmountCentsSchema,
  customerName: CustomerNameSchema,
};

export const CreatePaymentRequestSchema = z.discriminatedUnion('method', [
  z.object({ ...PaymentBase, method: z.literal('card'), card: CardDetailsSchema }),
  z.object({ ...PaymentBase, method: z.literal('check'), check: CheckDetailsSchema }),
]);
export type CreatePaymentRequestInput = z.input<typeof CreatePaymentRequestSchema>;
export type CreatePaymentRequest = z.output<typeof CreatePaymentRequestSchema>;

export const LoginRequestSchema = z.object({
  email: z
    .string({ error: 'Enter your email' })
    .trim()
    .toLowerCase()
    .min(1, { error: 'Enter your email' })
    .pipe(z.email({ error: 'Enter a valid email' })),
  password: z.string({ error: 'Enter your password' }).min(1, { error: 'Enter your password' }),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

// ---------- API: responses ----------

export const LoginResponseSchema = z.object({
  token: z.string(),
  expiresAt: z.iso.datetime(),
});
export type LoginResponse = z.infer<typeof LoginResponseSchema>;

/** What the server stores and returns: never a full card number or CVV (DECISIONS B5). */
export const PaymentSchema = z.object({
  id: z.string(),
  amountCents: z.number().int(),
  currency: z.literal('USD'),
  customerName: z.string(),
  method: z.enum(PAYMENT_METHODS),
  status: z.enum(PAYMENT_STATUSES),
  failureReason: z.string().optional(),
  createdAt: z.iso.datetime(),
  card: z
    .object({
      brand: z.enum(CARD_BRANDS),
      last4: z.string().length(4),
      expMonth: z.number().int().min(1).max(12),
      expYear: z.number().int(),
    })
    .optional(),
  check: z
    .object({
      routingNumber: z.string().length(9),
      accountLast4: z.string().length(4),
      checkNumber: z.string(),
    })
    .optional(),
});
export type Payment = z.infer<typeof PaymentSchema>;

// ---------- API: reports ----------

export const PAYMENT_LIST_MAX_LIMIT = 100;

/** GET /payments query. `from`/`to` are instants; the app computes them in the user's time zone. */
export const ListPaymentsQuerySchema = z
  .object({
    from: z.iso.datetime({ offset: true }).optional(),
    to: z.iso.datetime({ offset: true }).optional(),
    method: z.enum(PAYMENT_METHODS).optional(),
    status: z.enum(PAYMENT_STATUSES).optional(),
    limit: z.coerce.number().int().min(1).max(PAYMENT_LIST_MAX_LIMIT).default(50),
    /** Opaque cursor from the previous page's `nextCursor`. */
    cursor: z.string().optional(),
  })
  .refine((q) => !q.from || !q.to || Date.parse(q.from) <= Date.parse(q.to), {
    error: '`from` must be before `to`',
    path: ['from'],
  });
export type ListPaymentsQuery = z.input<typeof ListPaymentsQuerySchema>;

export const ListPaymentsResponseSchema = z.object({
  items: z.array(PaymentSchema),
  nextCursor: z.string().nullable(),
  /** Totals over every payment matching the filters, not just this page. */
  summary: z.object({
    count: z.number().int(),
    succeededCount: z.number().int(),
    failedCount: z.number().int(),
    collectedCents: z.number().int(),
  }),
});
export type ListPaymentsResponse = z.infer<typeof ListPaymentsResponseSchema>;

// ---------- API: home stats ----------

const PeriodSchema = z.object({
  collectedCents: z.number().int(),
  count: z.number().int(),
  /** Same-length period just before, for the trend arrow. */
  previousCollectedCents: z.number().int(),
});

/** Days in the insights window (four calendar weeks, ending today). */
export const INSIGHTS_DAYS = 28;

const InsightsSchema = z.object({
  /** Consecutive days with a paid payment, ending today (or yesterday, if today has none yet). */
  streakDays: z.number().int(),
  /** Whether today already counts toward the streak. */
  streakIncludesToday: z.boolean(),
  /** INSIGHTS_DAYS days, oldest first, ending today; paid payments only. */
  heatmap: z.array(
    z.object({ date: z.string(), collectedCents: z.number().int(), count: z.number().int() }),
  ),
  /** Best day in the window before today; null when nothing was collected. */
  bestDay: z.object({ date: z.string(), collectedCents: z.number().int() }).nullable(),
  /** Paid payments per local hour (0–23) over the window. */
  hourly: z.array(z.number().int()).length(24),
  /** Top customers by amount collected over the window, at most 3. */
  topCustomers: z.array(
    z.object({ name: z.string(), collectedCents: z.number().int(), count: z.number().int() }),
  ),
  /** Over the last 7 days, paid payments only; null when there were none. */
  averageTicketCents: z.number().int().nullable(),
  largestPayment: z
    .object({ amountCents: z.number().int(), customerName: z.string(), createdAt: z.string() })
    .nullable(),
});
export type Insights = z.infer<typeof InsightsSchema>;

export const StatsResponseSchema = z.object({
  timeZone: z.string(),
  /** Today so far, compared with yesterday up to the same time. */
  today: PeriodSchema,
  /** Last 7 days including today, compared with the 7 days before. */
  last7Days: PeriodSchema,
  /** Oldest first, ending today. Dates are YYYY-MM-DD in `timeZone`. */
  daily: z.array(z.object({ date: z.string(), collectedCents: z.number().int() })),
  dailyGoalCents: z.number().int(),
  /** Collected amounts over the last 7 days. */
  methodSplit: z.object({ cardCents: z.number().int(), checkCents: z.number().int() }),
  /** Succeeded ÷ all attempts over the last 7 days; null when there were none. */
  successRate: z.number().min(0).max(1).nullable(),
  recent: z.array(PaymentSchema),
  insights: InsightsSchema,
});
export type StatsResponse = z.infer<typeof StatsResponseSchema>;

/** Error body for every non-2xx response. */
export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    /** Field path → message, for validation errors. */
    fields: z.record(z.string(), z.string()).optional(),
  }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

/** Flattens Zod issues into { "card.number": "message" } for forms and API errors. */
export function issuesToFieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_';
    out[key] ??= issue.message;
  }
  return out;
}
