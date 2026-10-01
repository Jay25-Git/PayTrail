import { z } from "zod";
import { AMOUNT_PATTERN } from "@/lib/money";
import { TRANSACTION_STATUSES, TRANSACTION_TYPES } from "@/lib/types";

const optionalUuid = z.uuid().nullish();

// ---------------------------------------------------------------- payees
const payeeShape = {
  name: z.string().trim().min(1, "Name is required").max(120),
  upi_id: z.string().trim().max(120).nullish(),
  phone: z.string().trim().max(30).nullish(),
  default_category_id: optionalUuid,
  is_personal: z.boolean(),
};

export const payeeCreateSchema = z.object({
  ...payeeShape,
  is_personal: payeeShape.is_personal.default(false),
});

export const payeeUpdateSchema = z.object({ id: z.uuid() }).extend(z.object(payeeShape).partial().shape);

export type PayeeCreateInput = z.infer<typeof payeeCreateSchema>;
export type PayeeUpdateInput = z.infer<typeof payeeUpdateSchema>;

// ---------------------------------------------------------------- transactions
// Amounts travel as strings so money never passes through a float.
const amountSchema = z
  .string()
  .trim()
  .regex(AMOUNT_PATTERN, "Enter a valid amount, up to 2 decimals")
  .refine((v) => Number(v) > 0, "Amount must be more than zero");

const transactionShape = {
  amount: amountSchema,
  type: z.enum(TRANSACTION_TYPES),
  status: z.enum(TRANSACTION_STATUSES),
  paid_at: z.iso.datetime({ offset: true }),
  utr: z.string().trim().max(40).nullish(),
  payee_id: optionalUuid,
  site_id: optionalUuid,
  category_id: optionalUuid,
  note: z.string().trim().max(500).nullish(),
  screenshot_path: z.string().max(300).nullish(),
  screenshot_hash: z.string().regex(/^[0-9a-f]{64}$/).nullish(),
  has_proof: z.boolean(),
  needs_review: z.boolean(),
};

export const transactionCreateSchema = z.object({
  ...transactionShape,
  type: transactionShape.type.default("expense"),
  status: transactionShape.status.default("paid"),
  has_proof: transactionShape.has_proof.default(false),
  // Left undefined so the server can decide (category missing or auto-suggested => review)
  needs_review: transactionShape.needs_review.optional(),
});

/** PATCH body: every field optional, no defaults, so omitted fields are left alone. */
export const transactionUpdateSchema = z.object(transactionShape).partial();

export type TransactionCreateInput = z.infer<typeof transactionCreateSchema>;
export type TransactionUpdateInput = z.infer<typeof transactionUpdateSchema>;

export const transactionListQuerySchema = z.object({
  site: z.uuid().optional(),
  payee: z.uuid().optional(),
  category: z.uuid().optional(),
  status: z.enum(TRANSACTION_STATUSES).optional(),
  needs_review: z.literal("true").optional(),
  /** IST calendar days, yyyy-mm-dd, inclusive. */
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  page: z.coerce.number().int().min(1).default(1),
});

// ---------------------------------------------------------------- UI form (Add / Edit)
export const transactionFormSchema = z.object({
  amount: z
    .string()
    .trim()
    .min(1, "Enter the amount")
    .regex(AMOUNT_PATTERN, "Enter a valid amount, up to 2 decimals")
    .refine((v) => Number(v) > 0, "Amount must be more than zero"),
  type: z.enum(TRANSACTION_TYPES),
  status: z.enum(TRANSACTION_STATUSES),
  /** datetime-local value in IST, e.g. 2026-09-30T23:50 */
  paid_at: z.string().min(16, "Pick the payment date and time"),
  utr: z.string().trim().max(40),
  /** "" = none, "__new__" = create a person from new_payee_name */
  payee_id: z.string(),
  new_payee_name: z.string().trim().max(120),
  site_id: z.string(),
  category_id: z.string(),
  note: z.string().trim().max(500),
});

export type TransactionFormValues = z.infer<typeof transactionFormSchema>;
