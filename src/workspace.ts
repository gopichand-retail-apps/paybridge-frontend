import {
  api,
  ApiError,
  type PaymentIntent,
  type Reconciliation,
  type WebhookEvent,
} from "./api";
import type { useContent } from "./content-context";
import { errorMessage as resolveErrorMessage } from "./content-schema";

export type WorkspacePage =
  "overview" | "payments" | "webhooks" | "reconciliation" | "audit";
export type Toast = { message: string; kind: "success" | "error" };
export type WorkspaceData = {
  overview: Awaited<ReturnType<typeof api.overview>>;
  payments: PaymentIntent[];
  webhooks: WebhookEvent[];
  reconciliations: Reconciliation[];
  auditEvents: Awaited<ReturnType<typeof api.auditEvents>>["auditEvents"];
};

export async function fetchWorkspaceData(): Promise<WorkspaceData> {
  const [overview, payments, webhooks, reconciliations, auditEvents] =
    await Promise.all([
      api.overview(),
      api.payments({ limit: 100 }),
      api.webhooks(),
      api.reconciliations(),
      api.auditEvents(),
    ]);

  return {
    overview,
    payments: payments.paymentIntents,
    webhooks: webhooks.webhookEvents,
    reconciliations: reconciliations.reconciliations,
    auditEvents: auditEvents.auditEvents,
  };
}

export function isStateConflict(cause: unknown): boolean {
  return cause instanceof ApiError && cause.status === 409;
}

export function errorMessage(
  cause: unknown,
  model: ReturnType<typeof useContent>["model"],
  t: ReturnType<typeof useContent>["t"],
): string {
  return resolveErrorMessage(model, t, cause);
}
