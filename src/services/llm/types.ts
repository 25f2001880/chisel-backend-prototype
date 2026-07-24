import { z } from "zod";

export const Vector2Schema = z.object({
  x: z.number(),
  y: z.number(),
});

export const WallSchema = z.object({
  start: Vector2Schema,
  end: Vector2Schema,
  height: z.number().positive(),
  thickness: z.number().positive(),
});

export const DoorSchema = z.object({
  position: Vector2Schema,
  width: z.number().positive(),
  height: z.number().positive(),
});

export const WindowSchema = z.object({
  position: Vector2Schema,
  width: z.number().positive(),
  height: z.number().positive(),
});

export const FloorSchema = z.object({
  vertices: z.array(Vector2Schema).min(3),
});

export const DimensionsSchema = z.object({
  unit: z.string().min(1),
  scale: z.number().positive().optional(),
});

export const MetadataSchema = z.object({
  estimatedRooms: z.number().int().nonnegative().optional(),
  blueprintType: z.string().optional(),
});

export const ThreeBlueprintJSONSchema = z.object({
  walls: z.array(WallSchema).min(1),
  doors: z.array(DoorSchema),
  windows: z.array(WindowSchema),
  floors: z.array(FloorSchema).min(1),
  dimensions: DimensionsSchema,
  metadata: MetadataSchema,
});

export type ThreeBlueprintJSON = z.infer<typeof ThreeBlueprintJSONSchema>;
export type Vector2 = z.infer<typeof Vector2Schema>;

export class BlueprintFetchError extends Error {
  public readonly statusCode?: number;
  public readonly url: string;

  constructor(message: string, url: string, statusCode?: number) {
    super(message);
    this.name = "BlueprintFetchError";
    this.url = url;
    this.statusCode = statusCode;
  }
}

export class BlueprintLLMError extends Error {
  public readonly statusCode?: number;

  constructor(message: string, statusCode?: number) {
    super(message);
    this.name = "BlueprintLLMError";
    this.statusCode = statusCode;
  }
}

export class BlueprintParseError extends Error {
  public readonly rawResponse: string;

  constructor(message: string, rawResponse: string) {
    super(message);
    this.name = "BlueprintParseError";
    this.rawResponse = rawResponse;
  }
}

export class BlueprintValidationError extends Error {
  public readonly validationErrors: z.ZodIssue[];
  public readonly rawData: unknown;

  constructor(message: string, validationErrors: z.ZodIssue[], rawData: unknown) {
    super(message);
    this.name = "BlueprintValidationError";
    this.validationErrors = validationErrors;
    this.rawData = rawData;
  }
}
