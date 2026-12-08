import type { SelectProviderOptionDescriptor } from "@t3tools/contracts";

export const OPENAI_API_EFFORT_OPTION = "reasoningEffort";
export const OPENAI_API_DEFAULT_EFFORT = "default";

const EFFORT_LABELS = {
  none: "None",
  minimal: "Minimal",
  low: "Low",
  medium: "Medium",
  high: "High",
  xhigh: "Extra High",
  max: "Max",
} as const;

export type OpenAiApiReasoningEffort = keyof typeof EFFORT_LABELS;

const standard = ["low", "medium", "high"] as const;
const extended = [...standard, "xhigh"] as const;
const maximum = [...extended, "max"] as const;
const optionalExtended = ["none", ...extended] as const;
const optionalMaximum = ["none", ...maximum] as const;
const optionalStandard = ["none", ...standard] as const;
const minimalStandard = ["minimal", ...standard] as const;
const pro = ["medium", "high", "xhigh"] as const;

// /v1/models exposes IDs, without a per-model list of accepted request parameters.
// Match documented model aliases and their dated snapshots.
const reasoningEfforts = new Map<string, ReadonlyArray<OpenAiApiReasoningEffort>>([
  ["gpt-6.2-astra", maximum],
  ["gpt-6.2-sol", maximum],
  ["gpt-6-astra", maximum],
  ["gpt-6.1-sol", maximum],
  ["gpt-6.1-terra", optionalMaximum],
  ["gpt-6-sol", optionalMaximum],
  ["gpt-6-luna", optionalMaximum],
  ["gpt-5.6", optionalMaximum],
  ["gpt-5.6-sol", optionalMaximum],
  ["gpt-5.6-terra", optionalMaximum],
  ["gpt-5.6-luna", optionalMaximum],
  ["gpt-5.5", optionalExtended],
  ["gpt-5.5-pro", pro],
  ["gpt-5.4", optionalExtended],
  ["gpt-5.4-mini", optionalExtended],
  ["gpt-5.4-nano", optionalExtended],
  ["gpt-5.4-pro", pro],
  ["gpt-5.3-codex", extended],
  ["gpt-5.2", optionalExtended],
  ["gpt-5.2-pro", pro],
  ["gpt-5.2-codex", extended],
  ["gpt-5.1", optionalStandard],
  ["gpt-5.1-codex", standard],
  ["gpt-5.1-codex-max", extended],
  ["gpt-5.1-codex-mini", ["medium", "high"]],
  ["gpt-5", minimalStandard],
  ["gpt-5-mini", minimalStandard],
  ["gpt-5-nano", minimalStandard],
  ["gpt-5-codex", standard],
  ["o1", standard],
  ["o3", standard],
  ["o3-mini", standard],
  ["o4-mini", standard],
]);

function supportedEfforts(model: string): ReadonlyArray<OpenAiApiReasoningEffort> {
  return reasoningEfforts.get(model.replace(/-\d{4}-\d{2}-\d{2}$/u, "")) ?? [];
}

export function isOpenAiApiReasoningEffort(
  model: string,
  value: string | undefined,
): value is OpenAiApiReasoningEffort {
  return supportedEfforts(model).some((effort) => effort === value);
}

export function openAiApiEffortOption(model: string): SelectProviderOptionDescriptor | undefined {
  const efforts = supportedEfforts(model);
  if (efforts.length === 0) return undefined;
  return {
    id: OPENAI_API_EFFORT_OPTION,
    role: "reasoning",
    type: "select",
    label: "Thinking effort",
    currentValue: OPENAI_API_DEFAULT_EFFORT,
    options: [
      { id: OPENAI_API_DEFAULT_EFFORT, label: "Default", isDefault: true },
      ...efforts.map((effort) => ({ id: effort, label: EFFORT_LABELS[effort] })),
    ],
  };
}
