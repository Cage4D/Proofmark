import { Controller, Get, Query } from "@nestjs/common";
import { LookupResponse, type Network } from "@proofmark/shared";
import { NetworkPipe } from "../common/network.pipe";
import { RateLimit } from "../common/rate-limit.guard";
import { LookupService } from "./lookup.service";

@Controller("v1/lookup")
export class LookupController {
  constructor(private readonly lookup: LookupService) {}

  // Looking up a new contract runs its checks, so this has a limit too.
  @Get()
  @RateLimit({ bucket: "lookup", limit: 60, windowMs: 60_000 })
  async get(@Query("q") q?: string, @Query("network", NetworkPipe) network?: Network) {
    const data = await this.lookup.lookup(q ?? "", network ?? "testnet");
    return LookupResponse.parse({ data });
  }
}
