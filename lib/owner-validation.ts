import { z } from "zod";
export const instituteInput = z.object({
  name: z.string().trim().min(2).max(100),
  active: z.boolean(),
  storage_limit_bytes: z.number().int().min(1000000).max(1000000000000),
  student_limit: z.number().int().min(1).max(100000),
  upload_limit_bytes: z.number().int().min(1).max(20000000),
  subscription_expires_at: z.iso.datetime().nullable(),
});
export const adminInvitation = z.object({
  institute_id: z.uuid(),
  name: z.string().trim().min(2).max(100),
  email: z.email().transform((value) => value.toLowerCase()),
});
export const paymentInput = z.object({
  institute_id: z.uuid(),
  amount_minor: z.number().int().positive().max(100000000000),
  currency: z.string().regex(/^[A-Z]{3}$/),
  paid_at: z.iso.datetime(),
  reference: z.string().trim().min(1).max(200),
});
export const onboardingInput = instituteInput
  .omit({ active: true })
  .extend({
    request_id: z.uuid(),
    admin_name: z.string().trim().min(2).max(100),
    email: z.email().transform((value) => value.toLowerCase()),
    plan_type: z.enum(["trial", "paid"]),
    amount_minor: paymentInput.shape.amount_minor.optional(),
    currency: paymentInput.shape.currency.optional(),
    paid_at: paymentInput.shape.paid_at.optional(),
    reference: paymentInput.shape.reference.optional(),
  })
  .superRefine((value, ctx) => {
    if (
      !value.subscription_expires_at ||
      Date.parse(value.subscription_expires_at) <= Date.now()
    )
      ctx.addIssue({
        code: "custom",
        message: "Choose a future subscription or trial expiry.",
        path: ["subscription_expires_at"],
      });
    if (
      value.plan_type === "paid" &&
      (!value.amount_minor ||
        !value.currency ||
        !value.paid_at ||
        !value.reference)
    )
      ctx.addIssue({
        code: "custom",
        message: "Paid onboarding requires a received-payment record.",
        path: ["amount_minor"],
      });
  });
