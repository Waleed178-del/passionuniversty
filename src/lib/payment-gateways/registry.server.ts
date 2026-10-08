/**
 * Online payment gateways available to checkout. Adding a provider = write an
 * adapter implementing `PaymentGateway`, add it here, and register its row in
 * `payment_providers` (is_active gates it at runtime).
 */
import { shamcashGateway } from "./shamcash.server";
import { GatewayError, type PaymentGateway } from "./types";

const GATEWAYS: Record<string, PaymentGateway> = {
  [shamcashGateway.code]: shamcashGateway,
};

export const ONLINE_PROVIDER_CODES = Object.keys(GATEWAYS);

export function gatewayFor(code: string): PaymentGateway {
  const g = GATEWAYS[code];
  if (!g) throw new GatewayError("unknown_provider");
  return g;
}

/** Public origin the gateway can reach for callbacks and browser redirects. */
export function publicSiteUrl(): string {
  return (process.env["PUBLIC_SITE_URL"] ?? "https://www.piu-syr.education").replace(/\/+$/, "");
}
