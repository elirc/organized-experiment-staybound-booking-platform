/**
 * What this file does:
 * Calculates booking totals by applying nightly base rates, seasonal adjustments, and booking-level fees.
 * What calls it:
 * src/services/bookingService.ts and src/services/listingService.ts.
 * What it calls:
 * date-fns iteration helpers and pricing rule data from repository layer callers.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Applying a seasonal adjustment once per stay instead of once per applicable night.
 */
import type { SeasonalPricingRule } from "@prisma/client";
import { eachDayOfInterval, isWithinInterval } from "date-fns";

type PricingInput = {
  checkIn: Date;
  checkOut: Date;
  baseNightlyRateCents: number;
  cleaningFeeCents: number;
  serviceFeeCents: number;
  rules: SeasonalPricingRule[];
};

export type PricingBreakdown = {
  nightlyCount: number;
  subtotalCents: number;
  seasonalAdjustmentCents: number;
  cleaningFeeCents: number;
  serviceFeeCents: number;
  totalCents: number;
};

export function calculateBookingPrice(input: PricingInput): PricingBreakdown {
  const stayNights = eachDayOfInterval({
    start: input.checkIn,
    end: new Date(input.checkOut.getTime() - 24 * 60 * 60 * 1000),
  });

  let subtotalCents = 0;
  let seasonalAdjustmentCents = 0;

  for (const night of stayNights) {
    subtotalCents += input.baseNightlyRateCents;

    const nightlyAdjustment = input.rules.reduce((sum, rule) => {
      const applies = isWithinInterval(night, {
        start: rule.startDate,
        end: rule.endDate,
      });

      if (!applies) {
        return sum;
      }

      if (rule.adjustmentType === "PERCENTAGE") {
        return sum + Math.round((input.baseNightlyRateCents * rule.adjustmentValue) / 100);
      }

      return sum + rule.adjustmentValue;
    }, 0);

    seasonalAdjustmentCents += nightlyAdjustment;
  }

  const totalCents =
    subtotalCents +
    seasonalAdjustmentCents +
    input.cleaningFeeCents +
    input.serviceFeeCents;

  return {
    nightlyCount: stayNights.length,
    subtotalCents,
    seasonalAdjustmentCents,
    cleaningFeeCents: input.cleaningFeeCents,
    serviceFeeCents: input.serviceFeeCents,
    totalCents,
  };
}

// ⚠️ SENIOR NOTE: The nightly loop is intentional because “seasonal pricing” almost always becomes date-granular over time.
