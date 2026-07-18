import type { Booking, Listing, Payment, Review, SeasonalPricingRule, User } from "@prisma/client";

export type ListingWithCalendar = Listing & {
  host: Pick<User, "id" | "name" | "email" | "role">;
  pricingRules: SeasonalPricingRule[];
  bookings: Pick<Booking, "id" | "checkIn" | "checkOut" | "status">[];
  availabilityBlocks: {
    id: string;
    startDate: Date;
    endDate: Date;
    reason: string;
    note: string | null;
  }[];
  reviews: Pick<Review, "id" | "rating" | "body" | "createdAt">[];
};

export type BookingWithRelations = Booking & {
  listing: Listing & {
    host: Pick<User, "id" | "name" | "email" | "role">;
  };
  guest: Pick<User, "id" | "name" | "email" | "role">;
  payment: Payment | null;
};
