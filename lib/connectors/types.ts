// A connector lets DestinyAI look something up at its source (YouVersion,
// YouTube) instead of answering from what the model remembers. Each one is a
// file here that says which tools it adds, how to use them, and how to run
// them; lib/connectors/index.ts lists them. To add one: write the file, add it
// to that list. Nothing in assistant.server.ts needs to change.

import type OpenAI from "openai";

export type ConnectorTool = OpenAI.Chat.Completions.ChatCompletionTool & { type: "function" };

/** What running a tool gives back. */
export interface ConnectorOutcome {
  /** Sent to the model. Say what wasn't found, so it doesn't fill the gap itself. */
  data: Record<string, unknown>;
  /** A passage the source confirmed: the answer carries its verse card. */
  verse?: { passageId: string; label: string };
}

export interface Connector {
  id: string;
  /** The source's name, as a person would say it. */
  name: string;
  tools: ConnectorTool[];
  /** What the member sees while each tool runs ("Opening the Bible"). */
  statusLabels: Record<string, string>;
  /** Added to the system prompt while the connector is on. */
  guidance: string;
  /** False when it has no key: its tools aren't offered at all. */
  configured(): boolean;
  run(tool: string, args: Record<string, unknown>): Promise<ConnectorOutcome>;
}

export function unavailable(source: string): ConnectorOutcome {
  return { data: { available: false, reason: `${source} isn't responding right now. Say so, and don't answer from memory.` } };
}
