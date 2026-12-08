import { OpenAiApiSettings, ProviderDriverKind, TextGenerationError } from "@t3tools/contracts";
import * as AcpSessionRuntime from "@t3tools/provider-acp/server/AcpSessionRuntime";
import { AcpProviderCapabilitiesV2, makeAcpAdapterV2 } from "@t3tools/provider-acp/server/adapter";
import * as ProviderHost from "@t3tools/provider-core/server/ProviderHost";
import { AcpRequestError } from "effect-acp/errors";
import {
  defaultProviderContinuationIdentity,
  type ProviderDriver,
} from "@t3tools/provider-core/server/driver";
import { mergeProviderInstanceEnvironment } from "@t3tools/provider-core/server/instanceEnvironment";
import { withInstanceIdentity } from "@t3tools/provider-core/server/instanceIdentity";
import { makeManagedServerProvider } from "@t3tools/provider-core/server/managedProvider";
import { makeManualOnlyProviderMaintenanceCapabilities } from "@t3tools/provider-core/server/maintenanceResolver";
import {
  buildServerProvider,
  type ProviderProbeResult,
} from "@t3tools/provider-core/server/snapshotProbe";
import type { ProviderTextGeneration } from "@t3tools/provider-core/server/textGeneration";
import * as HostProcess from "@t3tools/shared/HostProcess";
import { resolveSelfInvocation, selfInvocationArgs } from "@t3tools/shared/nodeRuntime";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import type * as Scope from "effect/Scope";
import * as Stream from "effect/Stream";

import { ProviderDriverError } from "../Errors.ts";
import {
  isOpenAiApiAuthError,
  listOpenAiApiModels,
  OPENAI_API_TOOL_CALL_LIMIT,
  OPENAI_API_WORKER_COMMAND,
  OpenAiApiError,
  OpenAiApiModelList,
} from "../OpenAiApi.ts";
import { openAiApiEffortOption } from "../OpenAiApiReasoning.ts";
import {
  readWorkspaceClientTextFile,
  writeWorkspaceClientTextFile,
} from "../acp/WorkspaceClientFiles.ts";

const DRIVER_KIND = ProviderDriverKind.make("openaiApi");
const DISPLAY_NAME = "OpenAI API";
const encodeModelList = Schema.encodeEffect(OpenAiApiModelList);
const MAINTENANCE = makeManualOnlyProviderMaintenanceCapabilities({
  provider: DRIVER_KIND,
  packageName: null,
});

const unsupportedText = (operation: string) =>
  Effect.fail(
    new TextGenerationError({ operation, detail: "Use OpenAI API in a W2 conversation." }),
  );
const textGeneration: ProviderTextGeneration = {
  generateCommitMessage: () => unsupportedText("generateCommitMessage"),
  generatePrContent: () => unsupportedText("generatePrContent"),
  generateBranchName: () => unsupportedText("generateBranchName"),
  generateThreadTitle: () => unsupportedText("generateThreadTitle"),
  generateReviewGuide: () => unsupportedText("generateReviewGuide"),
  generateTranscriptionPostProcessing: () => unsupportedText("generateTranscriptionPostProcessing"),
};

export type OpenAiApiDriverEnv =
  | Exclude<Effect.Services<ReturnType<typeof makeAcpAdapterV2>>, Scope.Scope>
  | Path.Path;

export const OpenAiApiDriver: ProviderDriver<OpenAiApiSettings, OpenAiApiDriverEnv> = {
  driverKind: DRIVER_KIND,
  metadata: {
    displayName: DISPLAY_NAME,
    supportsMultipleInstances: true,
    hasDefaultInstance: false,
  },
  configSchema: OpenAiApiSettings,
  defaultConfig: () => ({ apiKey: "" }),
  create: Effect.fn("OpenAiApiDriver.create")(function* ({
    instanceId,
    displayName,
    accentColor,
    environment,
    enabled,
    config,
  }) {
    const host = yield* ProviderHost.ProviderHost;
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const hostEnv = yield* HostProcess.Environment;
    const processEnv = yield* mergeProviderInstanceEnvironment(environment, hostEnv);
    const key =
      typeof config.apiKey === "string"
        ? config.apiKey.trim() || processEnv.OPENAI_API_KEY?.trim() || ""
        : "";
    // Project commands use the host environment with the provider credential removed.
    const terminalEnv = Object.fromEntries(
      Object.entries(hostEnv).filter(([name]) => name.toUpperCase() !== "OPENAI_API_KEY"),
    );
    const selfInvocation = yield* resolveSelfInvocation();
    const sessionDirectory = path.join(host.paths.stateDir, "providers", "openai-api", instanceId);
    const continuationIdentity = defaultProviderContinuationIdentity({
      driverKind: DRIVER_KIND,
      instanceId,
    });
    const stampIdentity = withInstanceIdentity({
      instanceId,
      driverKind: DRIVER_KIND,
      displayName,
      accentColor,
      continuationGroupKey: continuationIdentity.continuationKey,
    });
    const buildSnapshot = (
      checkedAt: string,
      status: ProviderProbeResult["status"],
      auth: ProviderProbeResult["auth"],
      models: ReadonlyArray<string> = [],
      message?: string,
    ) => ({
      ...stampIdentity(
        buildServerProvider({
          driver: DRIVER_KIND,
          presentation: {
            displayName: DISPLAY_NAME,
            showInteractionModeToggle: false,
            reportsContextWindow: false,
            supportedRuntimeModes: ["approval-required", "auto-accept-edits", "full-access"],
          },
          enabled,
          checkedAt,
          models: models.map((id, index) => {
            const effort = openAiApiEffortOption(id);
            return {
              slug: id,
              name: id,
              isCustom: false,
              isDefault: index === 0,
              capabilities: effort === undefined ? null : { optionDescriptors: [effort] },
            };
          }),
          probe: { installed: true, version: null, status, auth, ...(message ? { message } : {}) },
        }),
      ),
      supportsTextGeneration: false,
    });
    const startedAt = DateTime.formatIso(yield* DateTime.now);
    const pending =
      enabled && key !== ""
        ? buildSnapshot(
            startedAt,
            "warning",
            { status: "unknown" },
            [],
            "Checking the OpenAI API model list…",
          )
        : buildSnapshot(
            startedAt,
            "error",
            { status: "unauthenticated" },
            [],
            "Set an OpenAI API key or OPENAI_API_KEY on this host.",
          );
    const checkProvider =
      !enabled || key === ""
        ? Effect.succeed(pending)
        : Effect.gen(function* () {
            const result = yield* Effect.tryPromise({
              try: (signal) => listOpenAiApiModels(key, signal),
              catch: OpenAiApiError.fromUnknown,
            }).pipe(Effect.result);
            const checkedAt = DateTime.formatIso(yield* DateTime.now);
            if (result._tag === "Failure") {
              return buildSnapshot(
                checkedAt,
                "error",
                { status: isOpenAiApiAuthError(result.failure) ? "unauthenticated" : "unknown" },
                [],
                result.failure.message,
              );
            }
            return result.success.length > 0
              ? buildSnapshot(
                  checkedAt,
                  "ready",
                  { status: "authenticated", label: "API key" },
                  result.success,
                )
              : buildSnapshot(
                  checkedAt,
                  "warning",
                  { status: "authenticated" },
                  [],
                  "This OpenAI project has no compatible models.",
                );
          });
    const snapshot = yield* makeManagedServerProvider({
      resolveMaintenance: () => Effect.succeed(MAINTENANCE),
      getSettings: Effect.void,
      streamSettings: Stream.empty,
      haveSettingsChanged: () => false,
      initialSnapshot: () => Effect.succeed(pending),
      checkProvider,
      refreshOnInterval: enabled && key !== "",
    }).pipe(
      Effect.mapError(
        (cause) =>
          new ProviderDriverError({
            driver: DRIVER_KIND,
            instanceId,
            detail: "Could not configure the OpenAI API provider.",
            cause,
          }),
      ),
    );
    const orchestrationAdapter = yield* makeAcpAdapterV2({
      instanceId,
      selfInvocation,
      clientTerminals: { environment: terminalEnv, shellCommands: true },
      flavor: {
        driver: DRIVER_KIND,
        capabilities: {
          ...AcpProviderCapabilitiesV2,
          turns: { ...AcpProviderCapabilitiesV2.turns, supportsNativeResume: true },
        },
        toolCallLimit: OPENAI_API_TOOL_CALL_LIMIT,
        clientFileSystem: {
          readTextFile: (request, cwd, extraRoots) =>
            readWorkspaceClientTextFile({
              fileSystem,
              path,
              cwd,
              allowedRoots: cwd === null ? extraRoots : [cwd, ...extraRoots],
              request,
            }),
          writeTextFile: (request, cwd) =>
            writeWorkspaceClientTextFile({ fileSystem, path, cwd, request }),
        },
        makeRuntime: Effect.fn("OpenAiApiDriver.makeRuntime")(function* ({
          processEnvironment,
          ...input
        }) {
          const current = yield* snapshot.getSnapshot;
          const modelList = yield* encodeModelList(current.models.map(({ slug }) => slug)).pipe(
            Effect.mapError(() =>
              AcpRequestError.internalError("Could not prepare the OpenAI model list."),
            ),
          );
          const context = yield* Layer.build(
            AcpSessionRuntime.layer({
              ...input,
              resumeMethod: "resume",
              spawn: {
                command: selfInvocation.command,
                args: selfInvocationArgs(selfInvocation, [
                  OPENAI_API_WORKER_COMMAND,
                  sessionDirectory,
                ]),
                cwd: input.cwd,
                env: {
                  ...processEnv,
                  ...processEnvironment,
                  OPENAI_API_KEY: key,
                  W2_OPENAI_API_MODELS: modelList,
                },
              },
            }),
          );
          return yield* Effect.service(AcpSessionRuntime.AcpSessionRuntime).pipe(
            Effect.provide(context),
          );
        }),
      },
    }).pipe(
      Effect.mapError(
        (cause) =>
          new ProviderDriverError({
            driver: DRIVER_KIND,
            instanceId,
            detail: "Could not create the OpenAI API session adapter.",
            cause,
          }),
      ),
    );
    return {
      instanceId,
      driverKind: DRIVER_KIND,
      continuationIdentity,
      displayName,
      accentColor,
      enabled,
      snapshot,
      orchestrationAdapter,
      textGeneration,
    };
  }),
};
