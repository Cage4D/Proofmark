import { Module } from "@nestjs/common";
import { HealthModule } from "./health/health.module";
import { PrismaModule } from "./prisma/prisma.module";
import { StellarModule } from "./stellar/stellar.module";
import { LookupModule } from "./lookup/lookup.module";
import { ContractsModule } from "./contracts/contracts.module";
import { WasmModule } from "./wasm/wasm.module";
import { ActivityModule } from "./activity/activity.module";
import { GuardModule } from "./guard/guard.module";
import { DemoModule } from "./demo/demo.module";
import { InternalModule } from "./internal/internal.module";
import { BadgeModule } from "./badge/badge.module";
import { AdminModule } from "./admin/admin.module";

@Module({
  imports: [
    PrismaModule,
    StellarModule,
    HealthModule,
    LookupModule,
    ContractsModule,
    WasmModule,
    ActivityModule,
    GuardModule,
    DemoModule,
    InternalModule,
    BadgeModule,
    AdminModule,
  ],
})
export class AppModule {}
