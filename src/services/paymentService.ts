/**
 * What this file does:
 * Simulates payment capture and refund calls behind a service boundary so the booking workflow stays provider-agnostic.
 * What calls it:
 * src/services/bookingService.ts.
 * What it calls:
 * Mock in-memory payload construction only in this learning project.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Calling a payment provider directly from a route handler and mixing network side effects with domain validation.
 */
export const paymentService = {
  async capturePayment(input: { bookingId: string; amountCents: number; paymentMethodToken: string }) {
    return {
      providerReference: `mock_cap_${input.bookingId}`,
      amountCents: input.amountCents,
      status: "CAPTURED" as const,
      processorPayload: {
        tokenSuffix: input.paymentMethodToken.slice(-4),
        capturedAt: new Date().toISOString(),
      },
    };
  },

  async refundPayment(input: { providerReference: string; amountCents: number }) {
    return {
      providerReference: input.providerReference,
      amountCents: input.amountCents,
      status: "REFUNDED" as const,
      processorPayload: {
        refundedAt: new Date().toISOString(),
      },
    };
  },
};

// ⚠️ SENIOR NOTE: The booking service passes the amount in from trusted booking totals so clients cannot underpay by tampering with payloads.
