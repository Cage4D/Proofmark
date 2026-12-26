import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";
import { loadEnv } from "./config";
import { ApiExceptionFilter } from "./common/api-exception.filter";
import { configureTrustProxy } from "./common/trust-proxy";
import { PrismaService } from "./prisma/prisma.service";
import { applyKnownNames } from "./verification/known-contracts";

async function bootstrap() {
  const env = loadEnv();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true, // the rebuild callback is signed over the exact bytes
    cors: { origin: env.CORS_ORIGIN.split(",").map((o) => o.trim()).filter(Boolean) },
  });
  configureTrustProxy(app, env.TRUST_PROXY);
  app.useGlobalFilters(new ApiExceptionFilter());
  await app.listen(env.PORT, "0.0.0.0");
  // Names are a convenience for search, so the API still runs without them.
  await applyKnownNames(app.get(PrismaService)).catch((error: unknown) => {
    console.error("[proofmark] couldn't update contract names", error);
  });
}

bootstrap().catch((error: unknown) => {
  console.error("[proofmark] the API couldn't start", error);
  process.exit(1);
});
