/**
 * Integration test for generateThreeJSBlueprint with mocked LLM.
 *
 * Run: npx ts-node src/services/llm/__tests__/generateBlueprint.test.ts
 *
 * Mocks: global fetch (image download) + @google/generative-ai SDK.
 */

import {
  ThreeBlueprintJSON,
  ThreeBlueprintJSONSchema,
  BlueprintFetchError,
  BlueprintParseError,
  BlueprintValidationError,
} from "../types";

// ─── Valid mock payload (every field populated) ────────────────────────────────

const VALID_BLUEPRINT: ThreeBlueprintJSON = {
  walls: [
    { start: { x: 0, y: 0 }, end: { x: 10, y: 0 }, height: 2.8, thickness: 0.15 },
    { start: { x: 10, y: 0 }, end: { x: 10, y: 8 }, height: 2.8, thickness: 0.15 },
    { start: { x: 10, y: 8 }, end: { x: 0, y: 8 }, height: 2.8, thickness: 0.15 },
    { start: { x: 0, y: 8 }, end: { x: 0, y: 0 }, height: 2.8, thickness: 0.15 },
    { start: { x: 5, y: 0 }, end: { x: 5, y: 5 }, height: 2.8, thickness: 0.15 },
  ],
  doors: [
    { position: { x: 2, y: 0 }, width: 0.9, height: 2.1 },
    { position: { x: 5, y: 3 }, width: 0.9, height: 2.1 },
  ],
  windows: [
    { position: { x: 7, y: 0 }, width: 1.2, height: 1.4 },
    { position: { x: 0, y: 4 }, width: 1.5, height: 1.4 },
  ],
  floors: [
    { vertices: [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 5 }, { x: 0, y: 5 }] },
    { vertices: [{ x: 5, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 8 }, { x: 5, y: 8 }] },
  ],
  dimensions: { unit: "meters", scale: 1 },
  metadata: { estimatedRooms: 2, blueprintType: "residential" },
};

// ─── Helpers ───────────────────────────────────────────────────────────────────

let callCount = 0;

/** Builds a mock of the Gemini SDK that returns the given text(s) in sequence. */
function mockGeminiModule(responses: string[]) {
  callCount = 0;

  // Mock @google/generative-ai before importing generateBlueprint
  const mockSendMessage = async (_msg: string) => {
    const text = responses[callCount] || responses[responses.length - 1];
    callCount++;
    return { response: { text: () => text } };
  };

  const mockStartChat = () => ({
    sendMessage: mockSendMessage,
  });

  const mockGetGenerativeModel = () => ({
    startChat: mockStartChat,
  });

  // Monkey-patch require cache
  const modulePath = require.resolve("@google/generative-ai");
  require.cache[modulePath] = {
    id: modulePath,
    filename: modulePath,
    loaded: true,
    children: [],
    paths: [],
    path: "",
    exports: {
      GoogleGenerativeAI: function () {
        return { getGenerativeModel: mockGetGenerativeModel };
      },
    },
  } as any;
}

/** Mock global fetch to return a tiny PNG for image URLs */
function mockFetch(behavior: "ok" | "404" | "network-error") {
  const fakePngBytes = Buffer.from("fake-png-bytes");
  (global as any).fetch = async (url: string, _opts?: any) => {
    if (behavior === "network-error") {
      throw new Error("Network unreachable");
    }
    if (behavior === "404") {
      return { ok: false, status: 404 } as Response;
    }
    return {
      ok: true,
      status: 200,
      headers: new Map([["content-type", "image/png"]]) as any,
      arrayBuffer: async () => fakePngBytes.buffer,
    } as unknown as Response;
  };
}

/** Clear module cache so generateBlueprint re-imports fresh */
function clearModuleCache() {
  const toDelete = Object.keys(require.cache).filter((k) =>
    k.includes("services/llm"),
  );
  toDelete.forEach((k) => delete require.cache[k]);
}

// ─── Test runner ───────────────────────────────────────────────────────────────

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    console.log(`  ✅ ${name}`);
    passed++;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`  ❌ ${name}\n     ${msg}`);
    failed++;
  }
}

function assert(condition: boolean, msg: string) {
  if (!condition) throw new Error(`Assertion failed: ${msg}`);
}

// ─── Tests ─────────────────────────────────────────────────────────────────────

async function runTests() {
  // Set env vars for all tests
  process.env.GEMINI_API_KEY = "test-key-not-real";
  process.env.LLM_MODEL = "gemini-2.0-flash";

  console.log("\n🧪 generateThreeJSBlueprint tests\n");

  // ── Test 1: Valid response ───────────────────────────────────────────────

  await test("returns valid ThreeBlueprintJSON on clean LLM response", async () => {
    clearModuleCache();
    mockFetch("ok");
    mockGeminiModule([JSON.stringify(VALID_BLUEPRINT)]);

    const { generateThreeJSBlueprint } = require("../index");
    const result = await generateThreeJSBlueprint("https://example.com/blueprint.png");

    assert(result.walls.length === 5, "should have 5 walls");
    assert(result.doors.length === 2, "should have 2 doors");
    assert(result.windows.length === 2, "should have 2 windows");
    assert(result.floors.length === 2, "should have 2 floors");
    assert(result.dimensions.unit === "meters", "unit should be meters");
    assert(result.dimensions.scale === 1, "scale should be 1");
    assert(result.metadata.estimatedRooms === 2, "estimatedRooms should be 2");
    assert(result.metadata.blueprintType === "residential", "blueprintType should be residential");

    // Verify every wall has all fields populated
    for (const wall of result.walls) {
      assert(typeof wall.start.x === "number", "wall.start.x is number");
      assert(typeof wall.start.y === "number", "wall.start.y is number");
      assert(typeof wall.end.x === "number", "wall.end.x is number");
      assert(typeof wall.end.y === "number", "wall.end.y is number");
      assert(wall.height > 0, "wall.height is positive");
      assert(wall.thickness > 0, "wall.thickness is positive");
    }

    // Verify parsed result passes Zod too
    const zodResult = ThreeBlueprintJSONSchema.safeParse(result);
    assert(zodResult.success, "result should pass Zod validation");
  });

  // ── Test 2: Markdown-fenced response ─────────────────────────────────────

  await test("strips markdown fences from LLM response", async () => {
    clearModuleCache();
    mockFetch("ok");
    const fencedResponse = "```json\n" + JSON.stringify(VALID_BLUEPRINT) + "\n```";
    mockGeminiModule([fencedResponse]);

    const { generateThreeJSBlueprint } = require("../index");
    const result = await generateThreeJSBlueprint("https://example.com/blueprint.png");

    assert(result.walls.length === 5, "should parse through fences");
  });

  // ── Test 3: Response with leading prose ──────────────────────────────────

  await test("strips leading/trailing prose from LLM response", async () => {
    clearModuleCache();
    mockFetch("ok");
    const proseResponse =
      "Here is the JSON output:\n" +
      JSON.stringify(VALID_BLUEPRINT) +
      "\nI hope this helps!";
    mockGeminiModule([proseResponse]);

    const { generateThreeJSBlueprint } = require("../index");
    const result = await generateThreeJSBlueprint("https://example.com/blueprint.png");

    assert(result.floors.length === 2, "should parse through prose");
  });

  // ── Test 4: Invalid schema → retry succeeds ─────────────────────────────

  await test("retries once on validation failure, succeeds on retry", async () => {
    clearModuleCache();
    mockFetch("ok");

    const invalidResponse = JSON.stringify({
      walls: [],  // min 1 required
      doors: [],
      windows: [],
      floors: [],  // min 1 required
      dimensions: { unit: "meters" },
      metadata: {},
    });

    mockGeminiModule([invalidResponse, JSON.stringify(VALID_BLUEPRINT)]);

    const { generateThreeJSBlueprint } = require("../index");
    const result = await generateThreeJSBlueprint("https://example.com/blueprint.png");

    assert(result.walls.length === 5, "retry should return valid data");
    assert(callCount === 2, "should have made exactly 2 LLM calls");
  });

  // ── Test 5: Both attempts fail → BlueprintValidationError ───────────────

  await test("throws BlueprintValidationError after both attempts fail", async () => {
    clearModuleCache();
    mockFetch("ok");

    const invalidResponse = JSON.stringify({
      walls: [],
      doors: [],
      windows: [],
      floors: [],
      dimensions: { unit: "meters" },
      metadata: {},
    });

    mockGeminiModule([invalidResponse, invalidResponse]);

    const { generateThreeJSBlueprint } = require("../index");
    try {
      await generateThreeJSBlueprint("https://example.com/blueprint.png");
      assert(false, "should have thrown");
    } catch (err: unknown) {
      const e = err as any;
      assert(e.name === "BlueprintValidationError", "should be BlueprintValidationError, got: " + e.name);
      assert(Array.isArray(e.validationErrors) && e.validationErrors.length > 0, "should have validation errors");
      assert(e.rawData !== undefined, "should include raw data");
    }
  });

  // ── Test 6: Bad URL → BlueprintFetchError ───────────────────────────────

  await test("throws BlueprintFetchError on 404", async () => {
    clearModuleCache();
    mockFetch("404");
    mockGeminiModule([JSON.stringify(VALID_BLUEPRINT)]);

    const { generateThreeJSBlueprint } = require("../index");
    try {
      await generateThreeJSBlueprint("https://example.com/missing.png");
      assert(false, "should have thrown");
    } catch (err: unknown) {
      const e = err as any;
      assert(e.name === "BlueprintFetchError", "should be BlueprintFetchError, got: " + e.name);
      assert(e.statusCode === 404, "should have status 404");
      assert(e.url === "https://example.com/missing.png", "should have URL");
    }
  });

  // ── Test 7: Network error → BlueprintFetchError ─────────────────────────

  await test("throws BlueprintFetchError on network failure", async () => {
    clearModuleCache();
    mockFetch("network-error");
    mockGeminiModule([JSON.stringify(VALID_BLUEPRINT)]);

    const { generateThreeJSBlueprint } = require("../index");
    try {
      await generateThreeJSBlueprint("https://example.com/unreachable.png");
      assert(false, "should have thrown");
    } catch (err: unknown) {
      const e = err as any;
      assert(e.name === "BlueprintFetchError", "should be BlueprintFetchError, got: " + e.name);
    }
  });

  // ── Test 8: Missing API key ─────────────────────────────────────────────

  await test("throws on missing GEMINI_API_KEY", async () => {
    clearModuleCache();
    mockFetch("ok");
    mockGeminiModule([JSON.stringify(VALID_BLUEPRINT)]);

    const savedKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    const { generateThreeJSBlueprint } = require("../index");
    try {
      await generateThreeJSBlueprint("https://example.com/blueprint.png");
      assert(false, "should have thrown");
    } catch (err: unknown) {
      assert(err instanceof Error, "should be Error");
      assert(
        (err as Error).message.includes("GEMINI_API_KEY"),
        "error should mention GEMINI_API_KEY",
      );
    } finally {
      process.env.GEMINI_API_KEY = savedKey;
    }
  });

  // ── Summary ──────────────────────────────────────────────────────────────

  console.log(`\n📊 Results: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error("Test runner crashed:", err);
  process.exit(1);
});
