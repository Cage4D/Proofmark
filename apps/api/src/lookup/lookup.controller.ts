import { Controller, Get, Query } from "@nestjs/common";
import { LookupResponse } from "@proofmark/shared";
import { LookupService } from "./lookup.service";

@Controller("v1/lookup")
export class LookupController {
  constructor(private readonly lookup: LookupService) {}

  @Get()
  async get(@Query("q") q?: string, @Query("network") network?: "testnet" | "mainnet") {
    const data = await this.lookup.lookup(q ?? "", network ?? "testnet");
    return LookupResponse.parse({ data });
  }
}
