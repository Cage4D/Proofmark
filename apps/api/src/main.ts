import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { loadEnv } from "./config";
import { ApiExceptionFilter } from "./common/api-exception.filter";

async function bootstrap() {
  const env = loadEnv();
  const app = await NestFactory.create(AppModule, { cors: { origin: env.CORS_ORIGIN.split(",").map((o) => o.trim()).filter(Boolean) } });
  app.useGlobalFilters(new ApiExceptionFilter());
  await app.listen(env.PORT, "0.0.0.0");
}

bootstrap();
