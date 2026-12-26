import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";
import { loadEnv } from "./config";
import { ApiExceptionFilter } from "./common/api-exception.filter";
import { configureTrustProxy } from "./common/trust-proxy";

async function bootstrap() {
  const env = loadEnv();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    cors: { origin: env.CORS_ORIGIN.split(",").map((o) => o.trim()).filter(Boolean) },
  });
  configureTrustProxy(app, env.TRUST_PROXY);
  app.useGlobalFilters(new ApiExceptionFilter());
  await app.listen(env.PORT, "0.0.0.0");
}

bootstrap().catch((error: unknown) => {
  console.error("[proofmark] the API couldn't start", error);
  process.exit(1);
});
