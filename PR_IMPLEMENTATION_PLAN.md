# PR: Migrate Blueprint Parser from Gemini to Anthropic

## What & Why

The existing `src/services/llm/` module used Google Gemini (`@google/generative-ai`) to parse blueprint images into structured JSON. We're migrating to Anthropic Claude to leverage improvements in vision accuracy and structured JSON output.

Additionally, a security issue was found and remediated: `seed-credentials.txt` was committed to the repo.

---

## Changes

### 🔒 Security (Step 0)
- `seed-credentials.txt` contained credentials and was tracked in git.
- **Remediation**: `git rm --cached` to stop tracking. Added to `.gitignore`.
- **Action needed**: Rotate those credentials manually. Purge from git history separately.

### ♻️ Service Rewrite — `src/services/llm/`

All four module files were rewritten:

#### `types.ts`
- **Removed** hand-written TypeScript interfaces (`Vector2`, `Wall`, `Door`, etc.).
- **Now uses** `z.infer<typeof ThreeBlueprintJSONSchema>` for `ThreeBlueprintJSON` and `Vector2` types — single source of truth from zod.
- **Added** `BlueprintLLMError` error class (was missing; only 3 error classes existed before).

#### `prompts.ts`
- System prompt unchanged (already LLM-agnostic, embeds literal JSON schema inline, forbids markdown/fences/explanatory text).
- **Removed** `buildRetryPrompt()` — retry logic is no longer needed (single-pass approach).

#### `generateBlueprint.ts`
Full rewrite from Gemini to Anthropic:

| Before (Gemini) | After (Anthropic) |
|---|---|
| `GoogleGenerativeAI` SDK | `@anthropic-ai/sdk` |
| `GEMINI_API_KEY` env var | `ANTHROPIC_API_KEY` env var |
| Downloads + base64-encodes image | Passes image URL directly (`source: { type: "url" }`) |
| Gemini chat session with retry on validation failure | Single `anthropic.messages.create()` call, no retry |
| Model: `gemini-2.0-flash` | Model: `claude-sonnet-4-6` |
| Heavy image download (up to 30s timeout) | Lightweight HEAD request to validate content-type (10s timeout) |

Pipeline:
1. Validate URL is `http://` or `https://`
2. HEAD the URL to confirm it returns a supported image content-type (`image/png`, `image/jpeg`, `image/webp`, `image/gif`) → throws `BlueprintFetchError` if not
3. Call Anthropic Messages API with the image as a URL content block + system prompt
4. Strip markdown fences from the response
5. `JSON.parse` → throws `BlueprintParseError` on failure
6. Validate parsed object against `ThreeBlueprintJSONSchema` → throws `BlueprintValidationError` on failure
7. Return typed `ThreeBlueprintJSON`

#### `index.ts`
- Now re-exports: `generateThreeJSBlueprint`, `ThreeBlueprintJSONSchema`, types (`ThreeBlueprintJSON`, `Vector2`), and all 4 error classes.

### 📦 Dependencies
- `package.json`: Added `"@anthropic-ai/sdk": "^0.114.0"` (zod was already present)
- `.env.example`: Added `ANTHROPIC_API_KEY=your_anthropic_api_key_here`

### ✅ Verification
- `tsc --noEmit` passes with zero errors.

---

## Files Changed

| File | Status |
|---|---|
| `.env.example` | Modified — added `ANTHROPIC_API_KEY` |
| `.gitignore` | Modified — added `seed-credentials.txt` |
| `package.json` | Modified — added `@anthropic-ai/sdk` |
| `package-lock.json` | Modified — auto-updated |
| `seed-credentials.txt` | Staged for deletion (`git rm --cached`) |
| `src/services/llm/types.ts` | Rewritten |
| `src/services/llm/prompts.ts` | Rewritten |
| `src/services/llm/generateBlueprint.ts` | Rewritten |
| `src/services/llm/index.ts` | Rewritten |

---

## Manual Steps Required
1. **Rotate secrets** from `seed-credentials.txt` (the file contents are compromised).
2. **Purge from git history** using `git filter-branch` or `bfg-repo-cleaner`.
3. Add `ANTHROPIC_API_KEY` to your production/staging environment variables.
