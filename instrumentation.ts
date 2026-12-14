import type { Instrumentation } from "next";

/**
 * Root wire for first-party server-error capture (ADR 0011 / E8 task-19).
 *
 * The helper is server-only and never throws; this hook only runs on the Node
 * runtime. Edge requests are skipped because the capture path uses the Neon
 * Pool writer.
 */
export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context,
) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { captureRequestError } = await import("./lib/observability/errors");
  await captureRequestError(error, request, context);
};
