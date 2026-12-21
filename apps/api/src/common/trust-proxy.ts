import type { NestExpressApplication } from "@nestjs/platform-express";

export function configureTrustProxy(app: NestExpressApplication, hops: number): void {
  app.set("trust proxy", hops > 0 ? hops : false);
}
