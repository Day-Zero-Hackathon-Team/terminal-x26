import OpenAI from "openai";

// Nemotron via NVIDIA's hosted, OpenAI-compatible API.
// Only the server talks to the model; apps/mcp and apps/web never see the key.

// Text goes to Ultra (text-only, strongest). Images go to Super VL, which reads them
// and returns plain text; that text then goes through the same Ultra extraction.
export const MODELS = {
  extract: process.env.NEMOTRON_EXTRACT_MODEL ?? "nvidia/nemotron-3-ultra-550b-a55b",
  vision: process.env.NEMOTRON_VISION_MODEL ?? "nvidia/nemotron-3.5-super-vl-120b-a12b",
  qa: process.env.NEMOTRON_QA_MODEL ?? "nvidia/nemotron-3.5-lightning-30b-a3b",
};

let client: OpenAI | null = null;

export function hasKey(): boolean {
  return Boolean(process.env.NVIDIA_API_KEY);
}

export function llm(): OpenAI {
  if (!hasKey()) throw new Error("NVIDIA_API_KEY is not set in apps/server/.env");
  client ??= new OpenAI({
    apiKey: process.env.NVIDIA_API_KEY,
    baseURL: process.env.NVIDIA_BASE_URL ?? "https://integrate.api.nvidia.com/v1",
  });
  return client;
}

/** One chat call that must return JSON. Throws on timeout or unparseable output. */
export async function chatJson<T>(opts: {
  model: string;
  system: string;
  user: string;
  timeoutMs: number;
  /** Ultra is a reasoning model, so give it room (BUILD_PLAN 3, Models). */
  maxTokens?: number;
  /**
   * Nemotron reasoning on/off. Off by default: on the sample sheet it roughly halves latency with the
   * same answer, and every fact is re-checked by code anyway. Turn it on for judgement calls (Safety).
   */
  thinking?: boolean;
}): Promise<T> {
  const body = {
    model: opts.model,
    temperature: 0,
    max_tokens: opts.maxTokens ?? 4000,
    response_format: { type: "json_object" as const },
    messages: [
      { role: "system" as const, content: opts.system },
      { role: "user" as const, content: opts.user },
    ],
    // NVIDIA-specific field, passed through by the OpenAI client.
    chat_template_kwargs: { enable_thinking: opts.thinking ?? false },
  };
  const res = await llm().chat.completions.create(body, { signal: AbortSignal.timeout(opts.timeoutMs) });
  const text = res.choices[0]?.message?.content ?? "";
  // Some models wrap JSON in a code fence or add reasoning first; take the outermost object.
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("Model did not return JSON");
  return JSON.parse(text.slice(start, end + 1)) as T;
}

const TRANSCRIBE_PROMPT = [
  "Transcribe this page of a hospital discharge sheet exactly as written.",
  "Keep the original line breaks, one printed line per output line.",
  "Copy every number, dose and unit exactly (for example 12.5 mg stays 12.5 mg).",
  "Do not summarise, explain, correct or add anything. If a word is unreadable, write [unreadable].",
  "Output only the transcribed text.",
].join(" ");

/**
 * Read one page image with the vision model (Super VL) and return its text.
 * `image` is a data URL ("data:image/png;base64,...") or an https URL.
 * The caller numbers the lines and sends them to the text model as usual.
 */
export async function transcribeImage(image: string, timeoutMs = 60_000): Promise<string> {
  const res = await llm().chat.completions.create(
    {
      model: MODELS.vision,
      temperature: 0,
      max_tokens: 4000,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: TRANSCRIBE_PROMPT },
            { type: "image_url", image_url: { url: image } },
          ],
        },
      ],
    },
    { signal: AbortSignal.timeout(timeoutMs) },
  );
  const text = res.choices[0]?.message?.content?.trim() ?? "";
  if (!text) throw new Error("Vision model returned no text");
  return text;
}

/** Several pages, in order, joined with the page markers numberLines() understands. */
export async function transcribePages(images: string[]): Promise<string> {
  const pages = await Promise.all(images.map((img) => transcribeImage(img)));
  return pages.map((p, i) => (i === 0 ? p : `--- page ${i + 1} ---\n${p}`)).join("\n");
}
