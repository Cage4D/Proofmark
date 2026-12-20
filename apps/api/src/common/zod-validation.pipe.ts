import { PipeTransform } from "@nestjs/common";
import type { ZodType } from "zod";
import { ApiError } from "./api-error";

export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    const parsed = this.schema.safeParse(value);
    if (!parsed.success) {
      throw new ApiError(400, "BAD_REQUEST", "Invalid request", {
        issues: parsed.error.issues.map((i) => ({ path: i.path, message: i.message })),
      });
    }
    return parsed.data;
  }
}
