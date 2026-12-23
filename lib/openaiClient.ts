import OpenAI from "openai";
import { getVercelOidcToken } from "@vercel/oidc";

// The one connection every AI feature uses: Smart Search, Alpha Ask, DestinyAI
// in Destiny One, speaker review, post suggestions and the audit assistant.
//
// Requests go through Vercel's AI Gateway, which speaks the OpenAI API, so the
// OpenAI SDK works unchanged. Set AI_PROVIDER=openai (and redeploy) to call
// OpenAI directly with OPENAI_API_KEY instead, e.g. if the gateway is down or
// out of credit.

const GATEWAY_URL = "https://ai-gateway.vercel.sh/v1";

export type AiRoute = "gateway" | "openai";

/** How AI requests leave this server, or null when nothing is configured. */
export function aiRoute(env: Record<string, string | undefined> = process.env): AiRoute | null {
  const direct: AiRoute | null = env.OPENAI_API_KEY ? "openai" : null;
  if (env.AI_PROVIDER === "openai") return direct;
  // Deployments on Vercel sign in to the gateway as themselves, with no key.
  if (env.AI_GATEWAY_API_KEY || env.VERCEL || env.VERCEL_OIDC_TOKEN) return "gateway";
  return direct;
}

let client: { route: AiRoute; openai: OpenAI } | null = null;

/** The shared client, or null when AI isn't configured, so callers can degrade instead of throwing. */
export function getOpenAI(): OpenAI | null {
  const route = aiRoute();
  if (!route) return null;
  if (client?.route !== route) {
    client = {
      route,
      openai:
        route === "gateway"
          ? new OpenAI({
              baseURL: GATEWAY_URL,
              // A function, so it runs per request: Vercel's token expires within the hour.
              apiKey: async () => process.env.AI_GATEWAY_API_KEY || (await getVercelOidcToken()),
            })
          : new OpenAI({ apiKey: process.env.OPENAI_API_KEY }),
    };
  }
  return client.openai;
}

/** Longest a waiting person is kept for the AI to start answering. */
const PATIENCE_MS = 12_000;

/**
 * For requests someone is watching. Left alone, the SDK waits as long as a rate
 * limit asks (often past the 30 seconds a route may run) and tries again, so
 * the person saw nothing at all. Here a rate limit or a slow start fails at
 * once, for the caller to say "try again", and any other blip gets one retry.
 */
export async function whileSomeoneWaits<T>(ask: (options: { maxRetries: number; timeout: number }) => Promise<T>): Promise<T> {
  const options = { maxRetries: 0, timeout: PATIENCE_MS };
  try {
    return await ask(options);
  } catch (err) {
    const dropped = err instanceof OpenAI.APIConnectionError && !(err instanceof OpenAI.APIConnectionTimeoutError);
    const broke = err instanceof OpenAI.APIError && typeof err.status === "number" && err.status >= 500;
    if (!dropped && !broke) throw err;
    return ask(options);
  }
}

/** The model used across Smart Search. Bumped from gpt-4.1-nano to reduce hallucinations. */
export const SMART_SEARCH_MODEL = "gpt-4.1-mini";

/**
 * The model fields of a request. Spread into every `chat.completions.create`
 * instead of passing `model`: the gateway names models by their maker, and
 * would otherwise also send requests to Microsoft Azure, which hosts the same
 * models. `only` keeps them with OpenAI, the company our privacy notices name.
 */
export function aiModel(model: string = SMART_SEARCH_MODEL, route: AiRoute | null = aiRoute()): { model: string } {
  if (route !== "gateway") return { model };
  const request = { model: `openai/${model}`, providerOptions: { gateway: { only: ["openai"] } } };
  return request;
}
