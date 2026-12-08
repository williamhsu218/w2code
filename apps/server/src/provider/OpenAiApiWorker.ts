// @effect-diagnostics nodeBuiltinImport:off
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as AcpAgent from "effect-acp/agent";
import { AcpRequestError, type AcpError } from "effect-acp/errors";
import type { SessionConfigOption } from "effect-acp/schema";
import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import * as Logger from "effect/Logger";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as NodeCrypto from "node:crypto";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";

import {
  listOpenAiApiModels,
  OPENAI_API_TOOL_CALL_LIMIT,
  openAiApiErrorMessage,
  openAiApiFunctionCall,
  OpenAiApiModelList,
  streamOpenAiApiResponse,
  summarizeOpenAiApiProgress,
  type OpenAiApiItem,
} from "./OpenAiApi.ts";
import {
  isOpenAiApiReasoningEffort,
  OPENAI_API_DEFAULT_EFFORT,
  OPENAI_API_EFFORT_OPTION,
  openAiApiEffortOption,
  type OpenAiApiReasoningEffort,
} from "./OpenAiApiReasoning.ts";
import { makeOpenAiApiTools, OPENAI_API_PROJECT_TOOLS } from "./OpenAiApiTools.ts";

const SESSION_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u;
type OpenAiTurnStop = "end_turn" | "max_turn_requests";

interface SessionState {
  readonly model: string;
  readonly history: ReadonlyArray<OpenAiApiItem>;
  readonly effort?: OpenAiApiReasoningEffort | undefined;
}

interface Session {
  readonly cwd: string;
  state: SessionState;
  active?: Fiber.Fiber<OpenAiTurnStop, AcpError>;
}

async function saveHistory(directory: string, id: string, state: SessionState) {
  await NodeFSP.mkdir(directory, { recursive: true, mode: 0o700 });
  const dest = NodePath.join(directory, `${id}.json`);
  const temp = `${dest}.${NodeCrypto.randomUUID()}.tmp`;
  try {
    await NodeFSP.writeFile(temp, JSON.stringify(state), {
      mode: 0o600,
      flag: "wx",
    });
    await NodeFSP.rename(temp, dest);
  } finally {
    await NodeFSP.rm(temp, { force: true }).catch(() => undefined);
  }
}

const SavedSession = Schema.fromJsonString(
  Schema.Struct({
    model: Schema.String,
    history: Schema.Array(Schema.Record(Schema.String, Schema.Unknown)),
    effort: Schema.optionalKey(Schema.String),
  }),
);
const decodeModelList = Schema.decodeSync(OpenAiApiModelList);
const decodeSavedSession = Schema.decodeEffect(SavedSession);

export async function runOpenAiApiWorker(directory: string) {
  const key = process.env.OPENAI_API_KEY?.trim() ?? "";
  const sessions = new Map<string, Session>();
  let models = decodeModelList(process.env.W2_OPENAI_API_MODELS ?? "[]");

  const program = Effect.gen(function* () {
    const agent = yield* AcpAgent.AcpAgent;
    const platform = yield* HostProcess.Platform;
    const instructions = [
      "You are assisting with a software project in W2 Code.",
      `The project runs on ${platform}. On Windows the terminal uses Git Bash when available and cmd.exe otherwise.`,
      "Use the project tools to inspect files, make edits, and run commands from the project directory.",
      "W2 controls approvals. If an operation is denied, respect that decision.",
    ].join(" ");
    const runNotification = Effect.runPromiseWith(yield* Effect.context<never>());
    const executeTool = makeOpenAiApiTools(agent);

    const loadModels = Effect.gen(function* () {
      if (models.length === 0) {
        models = yield* Effect.tryPromise({
          try: (signal) => listOpenAiApiModels(key, signal),
          catch: (error) => AcpRequestError.internalError(openAiApiErrorMessage(error)),
        });
      }
      const first = models[0];
      if (first === undefined) {
        return yield* AcpRequestError.invalidParams(
          "This OpenAI project has no compatible models.",
        );
      }
      return first;
    });
    const configOptions = ({ state }: Session): ReadonlyArray<SessionConfigOption> => {
      const options: SessionConfigOption[] = [
        {
          configId: "model",
          category: "model",
          type: "select",
          name: "Model",
          currentValue: state.model,
          options: models.map((id) => ({ value: id, name: id })),
        },
      ];
      const effortOption = openAiApiEffortOption(state.model);
      if (effortOption !== undefined) {
        options.push({
          configId: effortOption.id,
          category: "thought_level",
          type: "select",
          name: effortOption.label,
          currentValue: state.effort ?? OPENAI_API_DEFAULT_EFFORT,
          options: effortOption.options.map(({ id, label }) => ({ value: id, name: label })),
        });
      }
      return options;
    };
    const getSession = (id: string) => {
      const session = sessions.get(id);
      return session === undefined
        ? Effect.fail(AcpRequestError.resourceNotFound("OpenAI API session not found."))
        : Effect.succeed(session);
    };
    const store = (sessionId: string, session: Session, state: SessionState) =>
      Effect.tryPromise({
        try: () => saveHistory(directory, sessionId, state),
        catch: () => AcpRequestError.internalError("Could not save the OpenAI API session."),
      }).pipe(
        Effect.tap(() =>
          Effect.sync(() => {
            session.state = state;
          }),
        ),
        Effect.uninterruptible,
      );

    yield* agent.handleInitialize(() =>
      Effect.succeed({
        protocolVersion: 2,
        info: { name: "W2 OpenAI API", version: "1" },
        capabilities: { session: {} },
      }),
    );
    yield* agent.handleCreateSession(({ cwd }) =>
      Effect.gen(function* () {
        const model = yield* loadModels;
        const sessionId = NodeCrypto.randomUUID();
        const session: Session = { cwd, state: { model, history: [] } };
        yield* store(sessionId, session, session.state);
        sessions.set(sessionId, session);
        return { sessionId, configOptions: configOptions(session) };
      }),
    );
    yield* agent.handleResumeSession(({ sessionId, cwd }) =>
      Effect.gen(function* () {
        if (!SESSION_ID.test(sessionId)) {
          return yield* AcpRequestError.invalidParams("Invalid OpenAI API session ID.");
        }
        const model = yield* loadModels;
        const restoreError = () =>
          AcpRequestError.resourceNotFound("Could not restore the OpenAI API session.");
        const saved = yield* Effect.tryPromise({
          try: () => NodeFSP.readFile(NodePath.join(directory, `${sessionId}.json`), "utf8"),
          catch: restoreError,
        }).pipe(Effect.flatMap(decodeSavedSession), Effect.mapError(restoreError));
        const canKeepModel = models.includes(saved.model);
        const effort =
          canKeepModel && isOpenAiApiReasoningEffort(saved.model, saved.effort)
            ? saved.effort
            : undefined;
        const session: Session = {
          cwd,
          state: {
            model: canKeepModel ? saved.model : model,
            history: canKeepModel
              ? saved.history
              : saved.history.filter((item) => item.type !== "reasoning"),
            effort,
          },
        };
        sessions.set(sessionId, session);
        return { configOptions: configOptions(session) };
      }),
    );
    yield* agent.handleCloseSession(({ sessionId }) =>
      Effect.gen(function* () {
        const active = sessions.get(sessionId)?.active;
        if (active !== undefined) yield* Fiber.interrupt(active);
        sessions.delete(sessionId);
        return {};
      }),
    );
    yield* agent.handleSetSessionConfigOption(({ sessionId, configId, value }) =>
      Effect.gen(function* () {
        const session = yield* getSession(sessionId);
        if (typeof value !== "string") {
          return yield* AcpRequestError.invalidParams("Select a configuration option value.");
        }
        if (session.active !== undefined) {
          return yield* AcpRequestError.invalidParams(
            "Wait for the current OpenAI response before changing session options.",
          );
        }
        const { state } = session;
        if (configId === "model" && models.includes(value)) {
          if (state.model !== value) {
            yield* store(sessionId, session, {
              model: value,
              history: state.history.filter((item) => item.type !== "reasoning"),
            });
          }
        } else if (configId === OPENAI_API_EFFORT_OPTION) {
          const effort = value === OPENAI_API_DEFAULT_EFFORT ? undefined : value;
          if (effort !== undefined && !isOpenAiApiReasoningEffort(state.model, effort)) {
            return yield* AcpRequestError.invalidParams(
              "This model does not support that thinking effort.",
            );
          }
          if (state.effort !== effort) {
            yield* store(sessionId, session, { ...state, effort });
          }
        } else {
          return yield* AcpRequestError.invalidParams(
            "Select a model or thinking effort available to this OpenAI API project.",
          );
        }
        return { configOptions: configOptions(session) };
      }),
    );

    const runTurn = Effect.fn("OpenAiApi.prompt")(function* (
      sessionId: string,
      session: Session,
      text: string,
    ) {
      const state = session.state;
      const history: OpenAiApiItem[] = [...state.history, { role: "user", content: text }];
      for (let round = 0; round < OPENAI_API_TOOL_CALL_LIMIT; round++) {
        const output = yield* Effect.tryPromise({
          try: (signal) =>
            streamOpenAiApiResponse({
              key,
              model: state.model,
              effort: state.effort,
              history,
              tools: OPENAI_API_PROJECT_TOOLS,
              instructions,
              signal: AbortSignal.any([signal, AbortSignal.timeout(300_000)]),
              onText: (delta, reasoning) =>
                runNotification(
                  agent.client.sessionUpdate({
                    sessionId,
                    update: {
                      sessionUpdate: reasoning ? "agent_thought_chunk" : "agent_message_chunk",
                      content: { type: "text", text: delta },
                    },
                  }),
                  { signal },
                ),
            }),
          catch: (error) => AcpRequestError.internalError(openAiApiErrorMessage(error)),
        });
        const results: OpenAiApiItem[] = [];
        for (const item of output) {
          const call = openAiApiFunctionCall(item);
          if (call === undefined) continue;
          const result = yield* executeTool(sessionId, session.cwd, call).pipe(
            Effect.orElseSucceed(() => "Could not run the project tool. Check its arguments."),
          );
          results.push({ type: "function_call_output", call_id: call.id, output: result });
        }
        history.push(...output, ...results);
        yield* store(sessionId, session, { ...state, history: history.slice() });
        if (results.length === 0) return "end_turn" as const;
      }
      const summary = yield* Effect.tryPromise({
        try: (signal) =>
          summarizeOpenAiApiProgress({
            key,
            model: state.model,
            history,
            signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
          }),
        catch: (error) => AcpRequestError.internalError(openAiApiErrorMessage(error)),
      }).pipe(
        Effect.flatMap((result) =>
          result === null
            ? Effect.succeed(null)
            : store(sessionId, session, { ...state, history: history.concat(result.output) }).pipe(
                Effect.as(result.text),
              ),
        ),
        Effect.orElseSucceed(() => null),
      );
      yield* agent.client.sessionUpdate({
        sessionId,
        update: {
          sessionUpdate: "agent_message_chunk",
          content: {
            type: "text",
            text:
              summary ??
              `Paused after ${OPENAI_API_TOOL_CALL_LIMIT} project tool rounds. The tool results are saved in this conversation. Continue execution to pick up here.`,
          },
        },
      });
      return "max_turn_requests" as const;
    });

    yield* agent.handlePrompt(({ sessionId, prompt }) =>
      Effect.gen(function* () {
        const session = yield* getSession(sessionId);
        if (session.active !== undefined) {
          return yield* AcpRequestError.invalidParams("An OpenAI response is already in progress.");
        }
        const text = prompt
          .flatMap((block) => {
            if (block.type === "text") return [block.text];
            if (block.type === "resource_link") return [`Attached resource: ${block.uri}`];
            return [];
          })
          .join("\n\n");
        const fiber = yield* runTurn(sessionId, session, text).pipe(Effect.forkChild);
        session.active = fiber;
        const result = yield* Fiber.await(fiber).pipe(
          Effect.ensuring(
            Effect.sync(() => {
              delete session.active;
            }),
          ),
        );
        if (Exit.isFailure(result) && !Cause.hasInterruptsOnly(result.cause)) {
          return yield* Effect.failCause(result.cause);
        }
        yield* agent.client.sessionUpdate({
          sessionId,
          update: {
            sessionUpdate: "state_update",
            state: "idle",
            stopReason: Exit.isSuccess(result) ? result.value : "cancelled",
          },
        });
        return {};
      }),
    );
    yield* agent.handleCancel(({ sessionId }) =>
      Effect.suspend(() => {
        const active = sessions.get(sessionId)?.active;
        return active === undefined ? Effect.void : Fiber.interrupt(active);
      }),
    );

    yield* Stream.runDrain(agent.raw.notifications);
  }).pipe(
    Effect.provide(
      Layer.mergeAll(
        Layer.provide(AcpAgent.layerStdio(), NodeServices.layer),
        Logger.layer([], { mergeWithExisting: false }),
      ),
    ),
    Effect.scoped,
  );
  await Effect.runPromise(program);
}
