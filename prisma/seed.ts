import {
  BookingStatus,
  CancellationPolicy,
  ListingStatus,
  PricingAdjustmentType,
  PrismaClient,
  UserRole,
} from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.user.createMany({
    data: [
      { id: "guest-demo", email: "guest@example.com", name: "Grace Guest", role: UserRole.GUEST },
      { id: "host-demo", email: "host@example.com", name: "Hector Host", role: UserRole.HOST },
      { id: "admin-demo", email: "admin@example.com", name: "Avery Admin", role: UserRole.ADMIN },
    ],
    skipDuplicates: true,
  });

  const listing = await prisma.listing.upsert({
    where: { id: "listing-ocean-cabin" },
    update: {},
    create: {
      id: "listing-ocean-cabin",
      hostId: "host-demo",
      title: "Ocean Cabin with Sunset Deck",
      city: "Santa Cruz",
      country: "USA",
      description: "A cedar cabin with a west-facing deck, fire pit, and fast Wi-Fi for longer stays.",
      baseNightlyRateCents: 18000,
      cleaningFeeCents: 4500,
      serviceFeeCents: 2200,
      maxGuests: 4,
      status: ListingStatus.PUBLISHED,
      cancellationPolicy: CancellationPolicy.MODERATE,
      heroImageUrl: "https://images.unsplash.com/photo-1505693416388-ac5ce068fe85",
    },
  });

  await prisma.seasonalPricingRule.createMany({
    data: [
      {
        id: "rule-summer",
        listingId: listing.id,
        label: "Summer demand",
        startDate: new Date("2026-06-01"),
        endDate: new Date("2026-08-31"),
        adjustmentType: PricingAdjustmentType.PERCENTAGE,
        adjustmentValue: 18,
      },
      {
        id: "rule-holiday-prep",
        listingId: listing.id,
        label: "Holiday prep fee",
        startDate: new Date("2026-12-20"),
        endDate: new Date("2027-01-03"),
        adjustmentType: PricingAdjustmentType.FIXED_AMOUNT,
        adjustmentValue: 3500,
      },
    ],
    skipDuplicates: true,
  });

  await prisma.booking.upsert({
    where: { id: "booking-paid-demo" },
    update: {},
    create: {
      id: "booking-paid-demo",
      listingId: listing.id,
      guestId: "guest-demo",
      checkIn: new Date("2026-05-10"),
      checkOut: new Date("2026-05-14"),
      guestCount: 2,
      status: BookingStatus.PAID,
      subtotalCents: 72000,
      cleaningFeeCents: 4500,
      serviceFeeCents: 2200,
      seasonalAdjustmentCents: 0,
      totalCents: 78700,
      paidAt: new Date("2026-04-01"),
      approvedAt: new Date("2026-03-31"),
    },
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
