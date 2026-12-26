import { PipeTransform } from "@nestjs/common";
import { Network } from "@proofmark/shared";
import { ApiError } from "./api-error";

/** Reads a network from the path or query. A missing one means testnet. */
export class NetworkPipe implements PipeTransform<unknown, Network> {
  transform(value: unknown): Network {
    const parsed = Network.safeParse(value ?? "testnet");
    if (!parsed.success) throw new ApiError(400, "BAD_REQUEST", "Unknown network. Use testnet or mainnet.");
    return parsed.data;
  }
}
