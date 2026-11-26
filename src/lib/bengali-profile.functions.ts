import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { transliterate } from "@/lib/bengali-translit";

const InputSchema = z.object({
  name: z.string().max(160),
  qualifications: z.string().max(500),
  specialty: z.string().max(240),
  hospital: z.string().max(300),
  chamber: z.string().max(300),
  address: z.string().max(500),
  visitTime: z.string().max(240),
});

const BengaliProfileSchema = z.object({
  name: z.string(),
  qualifications: z.string(),
  specialty: z.string(),
  hospital: z.string(),
  chamber: z.string(),
  address: z.string(),
  visitTime: z.string(),
});

export type BengaliProfile = z.infer<typeof BengaliProfileSchema>;

type TranslationResult =
  | { translations: BengaliProfile; error: null }
  | { translations: null; error: string };

/**
 * Offline Bengali auto-fill: the curated dictionary + phonetic transliterator
 * in src/lib/bengali-translit.ts runs in the server function with no network
 * and no AI credits, so it always works.
 */
export const generateBengaliDoctorProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => InputSchema.parse(input))
  .handler(async ({ data }): Promise<TranslationResult> => {
    try {
      return {
        translations: {
          name: transliterate(data.name),
          qualifications: transliterate(data.qualifications),
          specialty: transliterate(data.specialty),
          hospital: transliterate(data.hospital),
          chamber: transliterate(data.chamber),
          address: transliterate(data.address),
          visitTime: transliterate(data.visitTime),
        },
        error: null,
      };
    } catch (e) {
      return {
        translations: null,
        error: e instanceof Error ? e.message : "Bengali details could not be generated.",
      };
    }
  });
