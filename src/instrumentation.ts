import type { Instrumentation } from "next";

/** Owner step 5: every unexpected server error goes to the internal error_log (no outside service). */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  const { logRequestError } = await import("@/lib/error-log-request");
  await logRequestError(err, request, context);
};
