// @effect-diagnostics globalFetch:off - read the native SSE body and propagate its AbortSignal.
import * as Schema from "effect/Schema";
import type { OpenAiApiReasoningEffort } from "./OpenAiApiReasoning.ts";

export type OpenAiApiItem = Readonly<Record<string, unknown>>;
export const OPENAI_API_WORKER_COMMAND = "__openai-api-acp";
export const OPENAI_API_TOOL_CALL_LIMIT = 32;
export const OpenAiApiModelList = Schema.fromJsonString(Schema.Array(Schema.String));

export class OpenAiApiError extends Schema.TaggedError<
  OpenAiApiError,
  { readonly brand: unique symbol }
>()("OpenAiApiError", { message: Schema.String, status: Schema.optionalKey(Schema.Number) }) {
  static fromUnknown(error: unknown) {
    return isOpenAiApiError(error)
      ? error
      : new OpenAiApiError({ message: "Could not contact the OpenAI API." });
  }
}

const isOpenAiApiError = Schema.is(OpenAiApiError);

export function openAiApiErrorMessage(error: unknown): string {
  return OpenAiApiError.fromUnknown(error).message;
}

function isObject(value: unknown): value is OpenAiApiItem {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isResponsesModel(id: string): boolean {
  const model = id.replace(/^ft:/u, "");
  // The model list also contains embeddings, image, audio and legacy completions models.
  return (
    /^(?:gpt-(?:4o|4\.1|4\.5|[5-9])(?=[.:-]|$)|o[1-9](?=[:-]|$))/u.test(model) &&
    !/(?:^|-)(?:audio|realtime|transcribe|tts|image|search|deep-research)(?:-|$)/u.test(model) &&
    !/^(?:o1-(?:mini|preview)|gpt-4o-realtime)(?:-|$)/u.test(model)
  );
}

export function isOpenAiApiAuthError(error: unknown): boolean {
  return isOpenAiApiError(error) && (error.status === 401 || error.status === 403);
}

async function openAiFetch(path: string, key: string, init: RequestInit) {
  if (key === "") {
    throw new OpenAiApiError({
      message: "Set an OpenAI API key or OPENAI_API_KEY on this host.",
      status: 401,
    });
  }
  const response = await fetch(`https://api.openai.com/v1/${path}`, {
    ...init,
    redirect: "error",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
  });
  if (response.ok) return response;
  await response.body?.cancel();
  const { status } = response;
  const message =
    status === 401
      ? "OpenAI rejected the API key."
      : status === 403
        ? "This OpenAI API key or project lacks permission for the request."
        : status === 429
          ? "OpenAI rejected the request because of a rate or quota limit."
          : `The OpenAI API returned HTTP ${status} for ${path}.`;
  throw new OpenAiApiError({ message, status });
}

export async function listOpenAiApiModels(key: string, signal: AbortSignal) {
  const response = await openAiFetch("models", key, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
  });
  const body: unknown = await response.json();
  if (!isObject(body) || !Array.isArray(body.data)) {
    throw new OpenAiApiError({ message: "OpenAI returned an invalid model list." });
  }
  const ids = body.data.flatMap((model: unknown) =>
    isObject(model) && typeof model.id === "string" && isResponsesModel(model.id) ? [model.id] : [],
  );
  return [...new Set(ids)].sort((a, b) => {
    // Put reusable aliases before versioned snapshots.
    const dated = (id: string) => Number(/-\d{4}-\d{2}-\d{2}$/u.test(id));
    return dated(a) - dated(b) || b.localeCompare(a, "en", { numeric: true });
  });
}

async function* sseData(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  let data: string[] = [];
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      pending += value;
      let newline = pending.indexOf("\n");
      while (newline !== -1) {
        const line = pending.slice(0, newline).replace(/\r$/u, "");
        pending = pending.slice(newline + 1);
        if (line.startsWith("data:")) {
          data.push(line.slice(5).replace(/^ /u, ""));
        } else if (line === "" && data.length > 0) {
          yield data.join("\n");
          data = [];
        }
        newline = pending.indexOf("\n");
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export async function streamOpenAiApiResponse(input: {
  readonly key: string;
  readonly model: string;
  readonly effort?: OpenAiApiReasoningEffort | undefined;
  readonly history: ReadonlyArray<OpenAiApiItem>;
  readonly tools: ReadonlyArray<OpenAiApiItem>;
  readonly instructions: string;
  readonly signal: AbortSignal;
  readonly onText: (delta: string, reasoning: boolean) => Promise<void>;
}): Promise<ReadonlyArray<OpenAiApiItem>> {
  const response = await openAiFetch("responses", input.key, {
    method: "POST",
    signal: input.signal,
    body: JSON.stringify({
      model: input.model,
      ...(input.effort === undefined ? {} : { reasoning: { effort: input.effort } }),
      input: input.history,
      instructions: input.instructions,
      stream: true,
      store: false,
      // The encrypted item permits stateless reasoning across function calls.
      include: ["reasoning.encrypted_content"],
      tools: input.tools,
      parallel_tool_calls: false,
    }),
  });
  if (!response.body) {
    throw new OpenAiApiError({ message: "OpenAI returned an empty response stream." });
  }
  for await (const data of sseData(response.body)) {
    if (data === "[DONE]") break;
    const event: unknown = JSON.parse(data);
    if (!isObject(event)) continue;
    switch (event.type) {
      case "response.output_text.delta":
      case "response.refusal.delta":
      case "response.reasoning_summary_text.delta":
        if (typeof event.delta === "string" && event.delta !== "") {
          await input.onText(event.delta, event.type === "response.reasoning_summary_text.delta");
        }
        break;
      case "response.completed": {
        const output = isObject(event.response) ? event.response.output : undefined;
        if (Array.isArray(output) && output.every(isObject)) return output;
        throw new OpenAiApiError({ message: "OpenAI returned an invalid completed response." });
      }
      case "error":
      case "response.failed":
        throw new OpenAiApiError({
          message: "OpenAI reported an error while generating the response.",
        });
      case "response.incomplete":
        throw new OpenAiApiError({ message: "OpenAI stopped before completing the response." });
    }
  }
  throw new OpenAiApiError({ message: "The OpenAI response stream ended before completion." });
}

export async function summarizeOpenAiApiProgress(
  input: Pick<
    Parameters<typeof streamOpenAiApiResponse>[0],
    "key" | "model" | "history" | "signal"
  >,
): Promise<{ readonly text: string; readonly output: ReadonlyArray<OpenAiApiItem> } | null> {
  let text = "";
  const output = await streamOpenAiApiResponse({
    ...input,
    tools: [],
    instructions:
      "The project tool limit paused this turn. Briefly summarize what the tool results confirm was done, any blockers, and the next step. Use the user's language and make clear which work is still pending.",
    onText: async (delta, reasoning) => {
      if (!reasoning) text += delta;
    },
  });
  const summary = text.trim();
  return summary === "" || output.some((item) => item.type === "function_call")
    ? null
    : { text: summary, output };
}

export function openAiApiFunctionCall(
  item: OpenAiApiItem,
): { readonly id: string; readonly name: string; readonly arguments: string } | undefined {
  if (
    item.type === "function_call" &&
    typeof item.call_id === "string" &&
    typeof item.name === "string" &&
    typeof item.arguments === "string"
  ) {
    return { id: item.call_id, name: item.name, arguments: item.arguments };
  }
  return undefined;
}
