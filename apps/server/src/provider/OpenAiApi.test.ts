import { afterEach, describe, expect, it, vi } from "@effect/vitest";

import { listOpenAiApiModels, streamOpenAiApiResponse } from "./OpenAiApi.ts";
import { openAiApiEffortOption } from "./OpenAiApiReasoning.ts";

afterEach(() => vi.unstubAllGlobals());

describe("OpenAI API provider", () => {
  it("uses the project's model list and omits modalities the Responses tools cannot use", async () => {
    const request = vi.fn(async () =>
      Response.json({
        data: [
          "gpt-5-mini",
          "gpt-4.1-mini",
          "gpt-5-mini",
          "text-embedding-3-small",
          "gpt-4o-realtime-preview",
        ].map((id) => ({ id })),
      }),
    );
    vi.stubGlobal("fetch", request);
    await expect(
      listOpenAiApiModels("synthetic-key", new AbortController().signal),
    ).resolves.toEqual(["gpt-5-mini", "gpt-4.1-mini"]);
    expect(request).toHaveBeenCalledWith(
      "https://api.openai.com/v1/models",
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer synthetic-key" }),
      }),
    );
  });

  it("offers the efforts supported by the selected model and its dated snapshots", () => {
    const choices = (model: string) => openAiApiEffortOption(model)?.options.map(({ id }) => id);
    expect(choices("gpt-6.2-sol")).toEqual(["default", "low", "medium", "high", "xhigh", "max"]);
    expect(choices("gpt-5.4-mini-2026-03-17")).toEqual([
      "default",
      "none",
      "low",
      "medium",
      "high",
      "xhigh",
    ]);
    expect(choices("gpt-5-mini")).toEqual(["default", "minimal", "low", "medium", "high"]);
    expect(choices("gpt-4.1-mini")).toBeUndefined();
  });

  it("sends a selected effort to Responses and omits the field at the API default", async () => {
    const bodies: unknown[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return new Response('data: {"type":"response.completed","response":{"output":[]}}\n\n');
    });
    const input = {
      key: "synthetic-key",
      model: "gpt-6.2-sol",
      history: [{ role: "user", content: "Check effort selection" }],
      tools: [],
      instructions: "",
      signal: new AbortController().signal,
      onText: async () => {},
    };
    await streamOpenAiApiResponse({ ...input, effort: "max" });
    await streamOpenAiApiResponse(input);
    expect(bodies[0]).toMatchObject({ model: "gpt-6.2-sol", reasoning: { effort: "max" } });
    expect(bodies[1]).not.toHaveProperty("reasoning");
  });

  it("streams split UTF-8 events and hands completed function calls back to the agent", async () => {
    const call = {
      type: "function_call",
      call_id: "call_1",
      name: "read_project_file",
      arguments: "{}",
    };
    const delta = 'data: {"type":"response.output_text.delta","delta":"你好"}\r\n\r\n';
    const complete = `data: ${JSON.stringify({
      type: "response.completed",
      response: { output: [call] },
    })}\r\n\r\n`;
    const encoder = new TextEncoder();
    const split = encoder.encode(delta.slice(0, delta.indexOf("你"))).length + 1;
    const bytes = encoder.encode(delta + complete);
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            new ReadableStream({
              start(controller) {
                controller.enqueue(bytes.subarray(0, split));
                controller.enqueue(bytes.subarray(split));
                controller.close();
              },
            }),
          ),
      ),
    );
    const onText = vi.fn(async () => {});
    await expect(
      streamOpenAiApiResponse({
        key: "synthetic-key",
        model: "gpt-5-mini",
        history: [{ role: "user", content: "Read the project" }],
        tools: [],
        instructions: "",
        signal: new AbortController().signal,
        onText,
      }),
    ).resolves.toEqual([call]);
    expect(onText).toHaveBeenCalledWith("你好", false);
  });
});
