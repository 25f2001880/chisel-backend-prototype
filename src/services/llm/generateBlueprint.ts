import Anthropic from "@anthropic-ai/sdk";
import {
  ThreeBlueprintJSON,
  ThreeBlueprintJSONSchema,
  BlueprintFetchError,
  BlueprintLLMError,
  BlueprintParseError,
  BlueprintValidationError,
} from "./types";
import { BLUEPRINT_SYSTEM_PROMPT } from "./prompts";

const SUPPORTED_CONTENT_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
];

function getConfig() {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error(
      "ANTHROPIC_API_KEY environment variable is not set. Add it to your .env file.",
    );
  }
  return { apiKey };
}

async function validateImageUrl(url: string): Promise<void> {
  let response: Response;
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10_000);
    response = await fetch(url, { method: "HEAD", signal: controller.signal });
    clearTimeout(timeoutId);
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new BlueprintFetchError(
        `Image HEAD request timed out: ${url}`,
        url,
      );
    }
    throw new BlueprintFetchError(
      `Failed to reach image URL: ${err instanceof Error ? err.message : String(err)}`,
      url,
    );
  }

  if (!response.ok) {
    throw new BlueprintFetchError(
      `Image URL returned HTTP ${response.status}: ${url}`,
      url,
      response.status,
    );
  }

  const contentType = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!SUPPORTED_CONTENT_TYPES.includes(contentType)) {
    throw new BlueprintFetchError(
      `Unsupported content-type "${contentType}" for blueprint URL. ` +
      `Expected one of: ${SUPPORTED_CONTENT_TYPES.join(", ")}`,
      url,
    );
  }
}

function cleanLLMResponse(raw: string): string {
  let cleaned = raw.trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*\n?/i, "");
  cleaned = cleaned.replace(/\n?```\s*$/i, "");
  const firstBrace = cleaned.indexOf("{");
  if (firstBrace > 0) {
    cleaned = cleaned.slice(firstBrace);
  }
  const lastBrace = cleaned.lastIndexOf("}");
  if (lastBrace !== -1 && lastBrace < cleaned.length - 1) {
    cleaned = cleaned.slice(0, lastBrace + 1);
  }
  return cleaned.trim();
}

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

export async function generateThreeJSBlueprint(
  blueprintUrl: string,
): Promise<ThreeBlueprintJSON> {
  const { apiKey } = getConfig();

  if (!blueprintUrl.startsWith("http://") && !blueprintUrl.startsWith("https://")) {
    throw new BlueprintFetchError(
      "Blueprint URL must use http or https protocol.",
      blueprintUrl,
    );
  }

  await validateImageUrl(blueprintUrl);

  const anthropic = new Anthropic({ apiKey });

  let response;
  try {
    response = await anthropic.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 4096,
      system: BLUEPRINT_SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: { type: "url", url: blueprintUrl },
            },
            {
              type: "text",
              text: "Analyze this blueprint and return the JSON as specified.",
            },
          ],
        },
      ],
    });
  } catch (err: unknown) {
    if (err instanceof Anthropic.APIError) {
      throw new BlueprintLLMError(
        `Anthropic API error (${err.status}): ${err.message}`,
        err.status,
      );
    }
    throw new BlueprintLLMError(
      `Anthropic request failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  const textBlock = response.content.find(
    (block): block is Anthropic.Messages.TextBlock => block.type === "text",
  );

  if (!textBlock) {
    throw new BlueprintLLMError("Anthropic response contained no text content block.");
  }

  const rawText = textBlock.text;
  const parsed = parseJSON(rawText);
  const validation = ThreeBlueprintJSONSchema.safeParse(parsed);

  if (!validation.success) {
    throw new BlueprintValidationError(
      `Blueprint JSON failed schema validation: ${validation.error.issues.length} issue(s).`,
      validation.error.issues,
      parsed,
    );
  }

  return validation.data;
}
