import { z } from 'zod';
import {
  consentVersionSchema,
  dateOfBirthSchema,
  normalizeBanglaDigits,
  objectIdSchema,
  phoneSchema,
} from './common.js';

/**
 * NID: 13 or 10 digits (PRD Appendix C). Porichoy checksum is verified
 * vendor-side — keep local validation to shape + obvious-forgery signals.
 */
export const nidNumberSchema = z
  .string()
  .trim()
  .transform(normalizeBanglaDigits)
  .refine((value) => /^(\d{10}|\d{13})$/.test(value), { message: 'invalid_nid' })
  .refine((value) => !/^(\d)\1+$/.test(value), { message: 'invalid_nid' });

/** Blank optional email is treated as "not provided" rather than invalid. */
const optionalEmailSchema = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().trim().toLowerCase().email('invalid_email').max(120).optional(),
);

export const kycSellerSchema = z.object({
  nidFrontMediaId: objectIdSchema,
  nidBackMediaId: objectIdSchema,
  selfieMediaId: objectIdSchema,
  livenessId: z.string().min(1).max(128).optional(),
  consentVersion: consentVersionSchema,
  /**
   * Applicant details. Optional at the API layer so the mobile flow (media
   * only) keeps working; the web seller form requires them.
   */
  sellerName: z.string().trim().min(2, 'invalid_name').max(120).optional(),
  phone: phoneSchema.optional(),
  email: optionalEmailSchema,
  address: z.string().trim().min(5, 'invalid_address').max(300).optional(),
  nidNumber: nidNumberSchema.optional(),
});
export type KycSellerInput = z.infer<typeof kycSellerSchema>;

export const kycBuyerSchema = z.object({
  nidFrontMediaId: objectIdSchema,
  nidBackMediaId: objectIdSchema,
  consentVersion: consentVersionSchema,
});
export type KycBuyerInput = z.infer<typeof kycBuyerSchema>;

export const kycRecoverSchema = z.object({
  selfieMediaId: objectIdSchema,
  livenessId: z.string().min(1).max(128),
});
export type KycRecoverInput = z.infer<typeof kycRecoverSchema>;

/** Vendor payload (Porichoy) — validated at the boundary, never trusted blindly. */
export const kycVendorResultSchema = z.object({
  txnId: z.string().min(1),
  nidNumber: nidNumberSchema,
  name: z.string().min(1).max(120),
  dateOfBirth: dateOfBirthSchema,
  photoMatch: z.boolean(),
  status: z.enum(['approved', 'rejected']),
  reasonCode: z.string().max(64).optional(),
});
export type KycVendorResult = z.infer<typeof kycVendorResultSchema>;
