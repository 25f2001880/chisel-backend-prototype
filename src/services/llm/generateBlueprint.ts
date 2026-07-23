import { GoogleGenerativeAI, Part } from "@google/generative-ai";
import {
  ThreeBlueprintJSON,
  ThreeBlueprintJSONSchema,
  BlueprintFetchError,
  BlueprintParseError,
  BlueprintValidationError,
} from "./types";
import { BLUEPRINT_SYSTEM_PROMPT, buildRetryPrompt } from "./prompts";

// ─── Environment ───────────────────────────────────────────────────────────────

function getConfig() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY environment variable is not set. " +
        "Add it to your .env file.",
    );
  }
  const model = process.env.LLM_MODEL || "gemini-2.0-flash";
  return { apiKey, model };
}

// ─── Image Fetching ────────────────────────────────────────────────────────────

/**
 * Fetch the blueprint image and return it as base64 + its MIME type.
 * Gemini expects inline base64 data, not raw URLs.
 */
async function fetchImageAsBase64(
  url: string,
): Promise<{ base64: string; mimeType: string }> {
  let response: Response;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30_000);

    response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new BlueprintFetchError(
        `Image fetch timed out after 30s: ${url}`,
        url,
      );
    }
    throw new BlueprintFetchError(
      `Failed to fetch image: ${err instanceof Error ? err.message : String(err)}`,
      url,
    );
  }

  if (!response.ok) {
    throw new BlueprintFetchError(
      `Image fetch returned HTTP ${response.status}: ${url}`,
      url,
      response.status,
    );
  }

  const contentType = response.headers.get("content-type") || "image/png";
  const mimeType = contentType.split(";")[0].trim();
  const arrayBuffer = await response.arrayBuffer();
  const base64 = Buffer.from(arrayBuffer).toString("base64");

  return { base64, mimeType };
}

// ─── Response Cleaning ─────────────────────────────────────────────────────────

/**
 * Strip accidental markdown fences, leading/trailing prose, or whitespace
 * that models sometimes emit even when told not to.
 */
function cleanLLMResponse(raw: string): string {
  let cleaned = raw.trim();

  // Remove ```json ... ``` or ``` ... ``` fences
  cleaned = cleaned.replace(/^```(?:json)?\s*\n?/i, "");
  cleaned = cleaned.replace(/\n?```\s*$/i, "");

  // If there's still prose before the first '{', strip it
  const firstBrace = cleaned.indexOf("{");
  if (firstBrace > 0) {
    cleaned = cleaned.slice(firstBrace);
  }

  // If there's prose after the last '}', strip it
  const lastBrace = cleaned.lastIndexOf("}");
  if (lastBrace !== -1 && lastBrace < cleaned.length - 1) {
    cleaned = cleaned.slice(0, lastBrace + 1);
  }

  return cleaned.trim();
}

// ─── JSON Parsing ──────────────────────────────────────────────────────────────

function parseJSON(raw: string): unknown {
  const cleaned = cleanLLMResponse(raw);
  try {
    return JSON.parse(cleaned);
  } catch {
    throw new BlueprintParseError(
      "LLM response is not valid JSON after cleaning.",
      raw,
    );
  }
}

// ─── Core ──────────────────────────────────────────────────────────────────────

/**
 * Takes a blueprint image URL, sends it to a vision-capable LLM,
 * and returns validated JSON conforming to ThreeBlueprintJSON.
 *
 * On validation failure, retries once with a correction prompt.
 * On second failure, throws BlueprintValidationError.
 */
export async function generateThreeJSBlueprint(
  blueprintUrl: string,
): Promise<ThreeBlueprintJSON> {
  const { apiKey, model: modelName } = getConfig();

  // 1. Fetch and encode the image
  const { base64, mimeType } = await fetchImageAsBase64(blueprintUrl);

  // 2. Build the Gemini request
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({ model: modelName });

  const imagePart: Part = {
    inlineData: { data: base64, mimeType },
  };

  const chat = model.startChat({
    history: [
      {
        role: "user",
        parts: [
          { text: BLUEPRINT_SYSTEM_PROMPT },
          imagePart,
          {
            text: "Analyze this blueprint and return the JSON as specified.",
          },
        ],
      },
    ],
  });

  // 3. First attempt
  const firstResult = await chat.sendMessage(
    "Analyze this blueprint and return the JSON as specified.",
  );
  const firstResponse = firstResult.response.text();
  const firstParsed = parseJSON(firstResponse);

  const firstValidation = ThreeBlueprintJSONSchema.safeParse(firstParsed);
  if (firstValidation.success) {
    return firstValidation.data;
  }

  // 4. Retry with validation errors
  const errorDetails = firstValidation.error.issues
    .map(
      (issue) =>
        `- Path: ${issue.path.join(".")} — ${issue.message}`,
    )
    .join("\n");

  const retryPrompt = buildRetryPrompt(errorDetails);
  const retryResult = await chat.sendMessage(retryPrompt);
  const retryResponse = retryResult.response.text();
  const retryParsed = parseJSON(retryResponse);

  const retryValidation = ThreeBlueprintJSONSchema.safeParse(retryParsed);
  if (retryValidation.success) {
    return retryValidation.data;
  }

  // 5. Both attempts failed
  throw new BlueprintValidationError(
    `Blueprint JSON failed schema validation after retry. ` +
      `${retryValidation.error.issues.length} issue(s) remaining.`,
    retryValidation.error.issues,
    retryParsed,
  );
}
