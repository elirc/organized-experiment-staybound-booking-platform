/**
 * What this file does:
 * Computes refund eligibility based on the listing cancellation policy and the timing of the cancellation.
 * What calls it:
 * src/services/bookingService.ts.
 * What it calls:
 * date-fns helpers.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Refunding the full total blindly and forgetting that some fees are intentionally non-refundable.
 */
import type { CancellationPolicy } from "@prisma/client";
import { differenceInCalendarDays } from "date-fns";

type CancellationQuoteInput = {
  cancellationPolicy: CancellationPolicy;
  checkIn: Date;
  subtotalCents: number;
  seasonalAdjustmentCents: number;
  cleaningFeeCents: number;
  serviceFeeCents: number;
  cancelledAt: Date;
};

export function calculateRefundQuote(input: CancellationQuoteInput) {
  const daysBeforeCheckIn = differenceInCalendarDays(input.checkIn, input.cancelledAt);
  const refundableBase =
    input.subtotalCents + input.seasonalAdjustmentCents + input.cleaningFeeCents;

  const refundPercentage = getRefundPercentage(input.cancellationPolicy, daysBeforeCheckIn);
  const refundableAmountCents = Math.round(refundableBase * refundPercentage);

  return {
    daysBeforeCheckIn,
    refundPercentage,
    refundableAmountCents,
    nonRefundableAmountCents:
      refundableBase + input.serviceFeeCents - refundableAmountCents,
  };
}

function getRefundPercentage(policy: CancellationPolicy, daysBeforeCheckIn: number) {
  switch (policy) {
    case "FLEXIBLE":
      return daysBeforeCheckIn >= 1 ? 1 : 0.5;
    case "MODERATE":
      if (daysBeforeCheckIn >= 5) {
        return 1;
      }

      return daysBeforeCheckIn >= 1 ? 0.5 : 0;
    case "STRICT":
      return daysBeforeCheckIn >= 7 ? 0.5 : 0;
    default:
      return 0;
  }
}

// ⚠️ SENIOR NOTE: Refund math should always start from server-owned booking totals, never from client-submitted expectations.
