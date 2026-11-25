import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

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

const outputSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    name: { type: "string" },
    qualifications: { type: "string" },
    specialty: { type: "string" },
    hospital: { type: "string" },
    chamber: { type: "string" },
    address: { type: "string" },
    visitTime: { type: "string" },
  },
  required: ["name", "qualifications", "specialty", "hospital", "chamber", "address", "visitTime"],
};

const errorMessage = (status: number, upstream: string) => {
  if (status === 402) return upstream || "AI credits are unavailable. Add credits, then try again.";
  if (status === 403)
    return upstream || "Bengali generation is currently disabled for this workspace.";
  if (status === 401) return "Bengali generation is not configured yet.";
  if (status === 429) return "Bengali generation is busy. Please try again shortly.";
  return upstream || "Bengali details could not be generated. Please try again.";
};

const readOutputText = async (response: Response) => {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let buffer = "";
  let output = "";

  while (true) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value ?? new Uint8Array(), { stream: !done });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data: ") || line === "data: [DONE]") continue;
      try {
        const event = JSON.parse(line.slice(6)) as {
          type?: string;
          delta?: string;
          response?: { output_text?: string };
        };
        if (event.type === "response.output_text.delta" && event.delta) output += event.delta;
        if (!output && event.type === "response.completed" && event.response?.output_text) {
          output = event.response.output_text;
        }
      } catch {
        // Ignore non-JSON SSE metadata lines.
      }
    }
    if (done) break;
  }
  return output;
};

export const generateBengaliDoctorProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => InputSchema.parse(input))
  .handler(async ({ data }): Promise<TranslationResult> => {
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) return { translations: null, error: "Bengali generation is not configured yet." };

    const response = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Lovable-API-Key": apiKey,
        "X-Lovable-AIG-SDK": "fetch",
      },
      body: JSON.stringify({
        model: "openai/gpt-6-astra",
        stream: true,
        reasoning: { effort: "low", summary: "auto" },
        input: [
          {
            role: "developer",
            content:
              "Convert a Bangladeshi doctor's professional profile into natural, print-ready Bengali. Transliterate personal and institution names accurately. Keep medical degree abbreviations such as MBBS, FCPS, MD, MS, FRCP and BMDC in Latin letters. Preserve every number, phone number, punctuation mark, day and time. Return an empty string for an empty source field. Return only the requested JSON object.",
          },
          {
            role: "user",
            content: `Create Bengali JSON for this profile: ${JSON.stringify(data)}`,
          },
        ],
        text: {
          format: {
            type: "json_schema",
            name: "bengali_doctor_profile",
            strict: true,
            schema: outputSchema,
          },
        },
      }),
    });

    if (!response.ok) {
      let upstream = "";
      try {
        const body = (await response.json()) as { error?: { message?: string }; message?: string };
        upstream = body.error?.message ?? body.message ?? "";
      } catch {
        // The status-specific message below remains safe and actionable.
      }
      return { translations: null, error: errorMessage(response.status, upstream) };
    }

    const text = await readOutputText(response);
    try {
      const translations = BengaliProfileSchema.parse(JSON.parse(text));
      return { translations, error: null };
    } catch {
      return {
        translations: null,
        error: "Bengali details were not returned correctly. Please try again.",
      };
    }
  });
