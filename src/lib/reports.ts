import { z } from "zod";

export const reportCategorySchema = z.enum([
  "aspirasi",
  "akademik",
  "layanan",
  "kekerasan",
  "lainnya",
]);

export const reportSubmissionSchema = z
  .object({
    categoryId: reportCategorySchema,
    title: z.string().trim().min(5).max(100),
    details: z.string().trim().min(20).max(3000),
    name: z.string().trim().max(100).optional().nullable(),
    contact: z.string().trim().max(100).optional().nullable(),
    turnstileToken: z.string().min(1).max(2048),
  })
  .strict();

export const reportStatusSchema = z
  .object({
    status: z.enum(["baru", "ditinjau", "ditindaklanjuti", "selesai"]),
    note: z.string().trim().max(4000).optional(),
  })
  .strict();

export const reportEditSchema = z
  .object({
    categoryId: reportCategorySchema,
    title: z.string().trim().min(5).max(100),
    details: z.string().trim().min(20).max(3000),
  })
  .strict();

export const adminInviteSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    email: z.email().max(254),
  })
  .strict();
