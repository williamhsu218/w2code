import type { AcpAgent } from "effect-acp/agent";
import { AcpRequestError } from "effect-acp/errors";
import type { ToolCallUpdate } from "effect-acp/schema";
import * as AcpV1 from "effect-acp/schema-v1";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import type { openAiApiFunctionCall } from "./OpenAiApi.ts";

const OUTPUT_LIMIT = 24_000;

function functionTool(name: string, description: string, properties: Record<string, unknown>) {
  return {
    type: "function",
    name,
    description,
    strict: true,
    parameters: {
      type: "object",
      properties,
      required: Object.keys(properties),
      additionalProperties: false,
    },
  };
}

const pathParameter = { type: "string", description: "Path relative to the project directory." };
export const OPENAI_API_PROJECT_TOOLS = [
  functionTool("read_project_file", "Read a UTF-8 project file. Use line ranges for long files.", {
    path: pathParameter,
    line: {
      type: ["integer", "null"],
      description: "First line, starting at 1. Null starts at the beginning.",
    },
    limit: {
      type: ["integer", "null"],
      description: "Maximum number of lines. Null reads to the end.",
    },
  }),
  functionTool("write_project_file", "Create or replace a UTF-8 file inside the current project.", {
    path: pathParameter,
    content: { type: "string", description: "Complete file contents." },
  }),
  functionTool(
    "run_project_command",
    "Run a command in the project directory and return its result.",
    {
      command: { type: "string", description: "Shell command to run in the current project." },
    },
  ),
];

const PathParameter = Schema.Trimmed.check(Schema.isMinLength(1), Schema.isMaxLength(4096));
const ReadArgs = Schema.Struct({
  path: PathParameter,
  line: Schema.optionalKey(Schema.NullOr(Schema.Int.check(Schema.isGreaterThan(0)))),
  limit: Schema.optionalKey(Schema.NullOr(Schema.Int.check(Schema.isGreaterThan(0)))),
});
const WriteArgs = Schema.Struct({ path: PathParameter, content: Schema.String });
const TerminalArgs = Schema.Struct({
  command: Schema.Trimmed.check(Schema.isMinLength(1), Schema.isMaxLength(30_000)),
});
const decodeArguments = Schema.decodeEffect(Schema.fromJsonString(Schema.Unknown));
const decodeReadArgs = Schema.decodeUnknownEffect(ReadArgs);
const decodeWriteArgs = Schema.decodeUnknownEffect(WriteArgs);
const decodeTerminalArgs = Schema.decodeUnknownEffect(TerminalArgs);
const decodeCreatedTerminal = Schema.decodeUnknownEffect(AcpV1.CreateTerminalResponse);
const decodeTerminalExit = Schema.decodeUnknownEffect(AcpV1.WaitForTerminalExitResponse);
const decodeTerminalOutput = Schema.decodeUnknownEffect(AcpV1.TerminalOutputResponse);
const decodeReadText = Schema.decodeUnknownEffect(AcpV1.ReadTextFileResponse);
const isAcpRequestError = Schema.is(AcpRequestError);

function terminalExitResult(
  status: AcpV1.WaitForTerminalExitResponse,
  output: AcpV1.TerminalOutputResponse,
) {
  return JSON.stringify({
    exitCode: status.exitCode ?? null,
    signal: status.signal ?? null,
    truncated: output.truncated,
    output: output.output,
  });
}

export function makeOpenAiApiTools(agent: AcpAgent["Service"]) {
  const performTerminalCommand = Effect.fn("OpenAiApi.runCommand")(function* (
    sessionId: string,
    cwd: string,
    command: string,
  ) {
    // Register cleanup before allowing Stop to interrupt an in-flight terminal creation.
    const request = yield* agent.raw
      .request("terminal/create", {
        sessionId,
        cwd,
        command,
        outputByteLimit: OUTPUT_LIMIT,
      })
      .pipe(Effect.flatMap(decodeCreatedTerminal));
    const terminal = { sessionId, terminalId: request.terminalId };
    const waitAndRead = Effect.gen(function* () {
      const status = yield* agent.raw
        .request("terminal/wait_for_exit", terminal)
        .pipe(Effect.flatMap(decodeTerminalExit));
      const output = yield* agent.raw
        .request("terminal/output", terminal)
        .pipe(Effect.flatMap(decodeTerminalOutput));
      return { ok: status.exitCode === 0, text: terminalExitResult(status, output) };
    });
    return { terminal, waitAndRead };
  });

  return Effect.fn("OpenAiApi.executeTool")(function* (
    sessionId: string,
    cwd: string,
    call: NonNullable<ReturnType<typeof openAiApiFunctionCall>>,
  ) {
    const args = yield* decodeArguments(call.arguments);
    const tool = yield* Effect.gen(function* () {
      switch (call.name) {
        case "read_project_file": {
          const { path, line, limit } = yield* decodeReadArgs(args);
          return {
            kind: "read" as const,
            title: `Read ${path}`,
            rawInput: { path },
            run: agent.raw.request("fs/read_text_file", { sessionId, path, line, limit }).pipe(
              Effect.flatMap(decodeReadText),
              Effect.map(({ content }) => ({
                ok: true,
                text:
                  content.length <= OUTPUT_LIMIT
                    ? content
                    : `${content.slice(0, OUTPUT_LIMIT)}\n[Output truncated. Read further lines if needed.]`,
              })),
            ),
          };
        }
        case "write_project_file": {
          const { path, content } = yield* decodeWriteArgs(args);
          return {
            kind: "edit" as const,
            title: `Write ${path}`,
            rawInput: { path },
            run: agent.raw
              .request("fs/write_text_file", { sessionId, path, content })
              .pipe(Effect.as({ ok: true, text: `Wrote ${path}.` })),
          };
        }
        case "run_project_command": {
          const { command } = yield* decodeTerminalArgs(args);
          return {
            kind: "execute" as const,
            title: command,
            rawInput: { command, cwd },
            run: Effect.uninterruptibleMask((restore) =>
              performTerminalCommand(sessionId, cwd, command).pipe(
                Effect.flatMap(({ terminal, waitAndRead }) =>
                  restore(waitAndRead.pipe(Effect.timeout("5 minutes"))).pipe(
                    Effect.ensuring(
                      agent.raw.request("terminal/release", terminal).pipe(Effect.ignore),
                    ),
                  ),
                ),
              ),
            ),
          };
        }
        default:
          return yield* AcpRequestError.invalidParams("Unknown project tool.");
      }
    });
    const toolCall = {
      toolCallId: call.id,
      name: call.name,
      kind: tool.kind,
      title: tool.title,
      rawInput: tool.rawInput,
      status: "pending",
    } satisfies ToolCallUpdate;
    yield* agent.client.sessionUpdate({
      sessionId,
      update: { sessionUpdate: "tool_call_update", ...toolCall },
    });
    const result = yield* Effect.gen(function* () {
      const { outcome } = yield* agent.client.requestPermission({
        sessionId,
        title: tool.title,
        subject: { type: "tool_call", toolCall },
        options: [
          { optionId: "allow_once", name: "Allow once", kind: "allow_once" },
          { optionId: "reject_once", name: "Reject", kind: "reject_once" },
        ],
      });
      if (outcome.outcome !== "selected" || outcome.optionId !== "allow_once") {
        return {
          ok: false,
          text: "Permission denied. Do not retry this action through another tool.",
        };
      }
      yield* agent.client.sessionUpdate({
        sessionId,
        update: { sessionUpdate: "tool_call_update", toolCallId: call.id, status: "in_progress" },
      });
      return yield* tool.run;
    }).pipe(
      Effect.catch((error) =>
        Effect.succeed({
          ok: false,
          text: isAcpRequestError(error)
            ? error.errorMessage
            : "The project tool failed or timed out.",
        }),
      ),
    );
    yield* agent.client.sessionUpdate({
      sessionId,
      update: {
        sessionUpdate: "tool_call_update",
        toolCallId: call.id,
        status: result.ok ? "completed" : "failed",
        content: [{ type: "content", content: { type: "text", text: result.text } }],
      },
    });
    return result.text;
  });
}
