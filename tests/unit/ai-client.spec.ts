import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test, expect } from "@playwright/test";
import { aiModel, aiRoute } from "../../lib/openaiClient";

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
