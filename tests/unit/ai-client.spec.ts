import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test, expect } from "@playwright/test";
import OpenAI from "openai";
import { aiModel, aiRoute, whileSomeoneWaits } from "../../lib/openaiClient";

/** Every AI feature shares one connection. These guard where it sends people's words. */

test("goes through the gateway on Vercel, or with a gateway key", () => {
  expect(aiRoute({ VERCEL: "1", OPENAI_API_KEY: "k" })).toBe("gateway");
  expect(aiRoute({ AI_GATEWAY_API_KEY: "k" })).toBe("gateway");
});

test("AI_PROVIDER=openai bypasses the gateway, if there's a key to do it with", () => {
  expect(aiRoute({ VERCEL: "1", AI_PROVIDER: "openai", OPENAI_API_KEY: "k" })).toBe("openai");
  expect(aiRoute({ VERCEL: "1", AI_PROVIDER: "openai" })).toBeNull();
});

test("local development works with just an OpenAI key, and is off with nothing", () => {
  expect(aiRoute({ OPENAI_API_KEY: "k" })).toBe("openai");
  expect(aiRoute({})).toBeNull();
});

test("through the gateway, requests may only go to OpenAI", () => {
  expect(aiModel("gpt-4.1-mini", "gateway")).toEqual({
    model: "openai/gpt-4.1-mini",
    providerOptions: { gateway: { only: ["openai"] } },
  });
  // OpenAI itself rejects fields it doesn't know.
  expect(aiModel("gpt-4.1-mini", "openai")).toEqual({ model: "gpt-4.1-mini" });
});

/** A request to an AI that gives these statuses in turn: how many tries it took, and how it ended. */
async function askWith(statuses: number[]) {
  let tries = 0;
  const openai = new OpenAI({
    apiKey: "k",
    fetch: async () => {
      const status = statuses[tries++] ?? 200;
      return new Response(JSON.stringify(status === 200 ? { choices: [] } : { error: { message: "no" } }), {
        status,
        headers: { "content-type": "application/json", "retry-after": "20" },
      });
    },
  });
  const ended = await whileSomeoneWaits((options) => openai.chat.completions.create({ ...aiModel("m", "openai"), messages: [] }, options)).then(
    () => "answered",
    (err: { status?: number }) => err.status,
  );
  return { tries, ended };
}

test("when the AI is busy, someone waiting is told at once, not after its retry delay", async () => {
  const started = Date.now();
  expect(await askWith([429, 200])).toEqual({ tries: 1, ended: 429 });
  expect(Date.now() - started).toBeLessThan(2000);
});

test("a blip at the AI's end gets one more try, and only one", async () => {
  expect(await askWith([500, 200])).toEqual({ tries: 2, ended: "answered" });
  expect(await askWith([503, 503, 200])).toEqual({ tries: 2, ended: 503 });
});

test("every AI request takes its model from aiModel()", () => {
  let requests = 0;
  for (const dir of ["app", "lib"]) {
    for (const file of readdirSync(join(process.cwd(), dir), { recursive: true, encoding: "utf8" })) {
      if (!/\.tsx?$/.test(file)) continue;
      const source = readFileSync(join(process.cwd(), dir, file), "utf8");
      for (const call of source.split("chat.completions.create(").slice(1)) {
        requests++;
        expect(call.slice(0, 60), join(dir, file)).toContain("...aiModel(");
      }
      if (join(dir, file) !== join("lib", "openaiClient.ts")) {
        expect(source, `${join(dir, file)}: use getOpenAI()`).not.toContain("new OpenAI(");
      }
    }
  }
  expect(requests).toBeGreaterThan(5);
});
