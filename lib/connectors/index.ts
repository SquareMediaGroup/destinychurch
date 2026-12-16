import "server-only";
import type { Connector, ConnectorTool } from "@/lib/connectors/types";
import { youtube } from "@/lib/connectors/youtube.server";
import { youversion } from "@/lib/connectors/youversion.server";

/** Every connector DestinyAI can use. ChurchSuite is next: its calendar is still Smart Search's find_events. */
const CONNECTORS: Connector[] = [youversion, youtube];

const active = () => CONNECTORS.filter((c) => c.configured());

export const connectorTools = (): ConnectorTool[] => active().flatMap((c) => c.tools);

/** The connector that owns a tool, or undefined when it's one of DestinyAI's other tools. */
export const connectorFor = (tool: string): Connector | undefined => active().find((c) => c.tools.some((t) => t.function.name === tool));

export const connectorGuidance = (): string =>
  active()
    .map((c) => `${c.name.toUpperCase()}\n${c.guidance}`)
    .join("\n\n");
