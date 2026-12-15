import { z } from 'zod';
import {
  CUSTOM_FIELDS_KEY,
  CUSTOM_SECTIONS_KEY,
  DUPLICATE_EXTENDED_FIELD_KEYS,
  EXTENDED_FIELD_META,
  type ProjectInputFieldMeta,
} from '@/lib/project-input-config';

// Build a Zod schema for extended_fields from EXTENDED_FIELD_META.
// Computed fields are allowed so users can override calculated results when needed.
// Kept out of project-input-config.ts so client bundles never pull in zod.
export function buildExtendedFieldsSchema(): z.ZodObject<Record<string, z.ZodOptional<z.ZodNullable<z.ZodTypeAny>>>> {
  const shape: Record<string, z.ZodOptional<z.ZodNullable<z.ZodTypeAny>>> = {};

  for (const [key, meta] of Object.entries(EXTENDED_FIELD_META) as [string, ProjectInputFieldMeta][]) {
    if (DUPLICATE_EXTENDED_FIELD_KEYS.has(key)) continue;
    if (meta.kind === 'number') {
      let numSchema = z.number();
      if (meta.min != null) numSchema = numSchema.min(meta.min);
      if (meta.max != null) numSchema = numSchema.max(meta.max);
      if (meta.decimals != null) {
        const multiplier = Math.pow(10, meta.decimals);
        numSchema = numSchema.refine(
          (v) => Number.isInteger(v * multiplier),
          `Must have at most ${meta.decimals} decimal place${meta.decimals === 1 ? '' : 's'}`,
        );
      }
      shape[key] = numSchema.nullable().optional();
    } else if (meta.kind === 'computed') {
      shape[key] = z.number().nullable().optional();
    } else if (meta.kind === 'select' && meta.options) {
      shape[key] = z.enum(meta.options as unknown as [string, ...string[]]).nullable().optional();
    } else {
      shape[key] = z.string().nullable().optional();
    }
  }

  const customFieldValueSchema = z.object({
    id: z.string().min(1),
    label: z.string().min(1).max(200),
    type: z.enum(['text', 'number']),
    value: z.union([z.string(), z.number(), z.null()]),
  });

  shape[CUSTOM_FIELDS_KEY] = z
    .record(z.string(), z.array(customFieldValueSchema))
    .nullable()
    .optional();

  shape[CUSTOM_SECTIONS_KEY] = z
    .array(z.object({
      id: z.string().min(1),
      title: z.string().min(1).max(200),
      fields: z.array(customFieldValueSchema),
    }))
    .nullable()
    .optional();

  return z.object(shape) as z.ZodObject<Record<string, z.ZodOptional<z.ZodNullable<z.ZodTypeAny>>>>;
}

// Pre-built schema instance
export const extendedFieldsSchema = buildExtendedFieldsSchema();
