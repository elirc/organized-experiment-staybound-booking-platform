CREATE TYPE "UserRole" AS ENUM ('GUEST', 'HOST', 'ADMIN');
CREATE TYPE "ListingStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');
CREATE TYPE "CancellationPolicy" AS ENUM ('FLEXIBLE', 'MODERATE', 'STRICT');
CREATE TYPE "BookingStatus" AS ENUM ('REQUESTED', 'APPROVED', 'REJECTED', 'PAID', 'CANCELLED', 'COMPLETED');
CREATE TYPE "PricingAdjustmentType" AS ENUM ('PERCENTAGE', 'FIXED_AMOUNT');
CREATE TYPE "AvailabilityBlockReason" AS ENUM ('HOST_BLOCK', 'MAINTENANCE');
CREATE TYPE "PaymentStatus" AS ENUM ('INITIATED', 'CAPTURED', 'REFUNDED', 'VOIDED');
CREATE TYPE "AuditEntityType" AS ENUM ('BOOKING', 'LISTING', 'REVIEW', 'PAYMENT');

CREATE TABLE "User" (
  "id" TEXT PRIMARY KEY,
  "email" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "role" "UserRole" NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Listing" (
  "id" TEXT PRIMARY KEY,
  "hostId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "title" TEXT NOT NULL,
  "city" TEXT NOT NULL,
  "country" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "baseNightlyRateCents" INTEGER NOT NULL,
  "cleaningFeeCents" INTEGER NOT NULL DEFAULT 0,
  "serviceFeeCents" INTEGER NOT NULL DEFAULT 0,
  "maxGuests" INTEGER NOT NULL,
  "status" "ListingStatus" NOT NULL DEFAULT 'DRAFT',
  "cancellationPolicy" "CancellationPolicy" NOT NULL,
  "heroImageUrl" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "SeasonalPricingRule" (
  "id" TEXT PRIMARY KEY,
  "listingId" TEXT NOT NULL REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "label" TEXT NOT NULL,
  "startDate" TIMESTAMP(3) NOT NULL,
  "endDate" TIMESTAMP(3) NOT NULL,
  "adjustmentType" "PricingAdjustmentType" NOT NULL,
  "adjustmentValue" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "AvailabilityBlock" (
  "id" TEXT PRIMARY KEY,
  "listingId" TEXT NOT NULL REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "startDate" TIMESTAMP(3) NOT NULL,
  "endDate" TIMESTAMP(3) NOT NULL,
  "reason" "AvailabilityBlockReason" NOT NULL,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Booking" (
  "id" TEXT PRIMARY KEY,
  "listingId" TEXT NOT NULL REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "guestId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "checkIn" TIMESTAMP(3) NOT NULL,
  "checkOut" TIMESTAMP(3) NOT NULL,
  "guestCount" INTEGER NOT NULL,
  "status" "BookingStatus" NOT NULL DEFAULT 'REQUESTED',
  "subtotalCents" INTEGER NOT NULL,
  "cleaningFeeCents" INTEGER NOT NULL,
  "serviceFeeCents" INTEGER NOT NULL,
  "seasonalAdjustmentCents" INTEGER NOT NULL,
  "totalCents" INTEGER NOT NULL,
  "cancellationReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "approvedAt" TIMESTAMP(3),
  "paidAt" TIMESTAMP(3),
  "cancelledAt" TIMESTAMP(3)
);

CREATE TABLE "Payment" (
  "id" TEXT PRIMARY KEY,
  "bookingId" TEXT NOT NULL UNIQUE REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "providerReference" TEXT NOT NULL,
  "amountCents" INTEGER NOT NULL,
  "status" "PaymentStatus" NOT NULL,
  "processorPayload" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "refundedAt" TIMESTAMP(3)
);

CREATE TABLE "Review" (
  "id" TEXT PRIMARY KEY,
  "bookingId" TEXT NOT NULL UNIQUE REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "listingId" TEXT NOT NULL REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "authorId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "recipientId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "rating" INTEGER NOT NULL,
  "body" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "AuditLog" (
  "id" TEXT PRIMARY KEY,
  "actorId" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "entityType" "AuditEntityType" NOT NULL,
  "entityId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "Listing_city_country_status_idx" ON "Listing"("city", "country", "status");
CREATE INDEX "Listing_hostId_status_idx" ON "Listing"("hostId", "status");
CREATE INDEX "SeasonalPricingRule_listingId_startDate_endDate_idx" ON "SeasonalPricingRule"("listingId", "startDate", "endDate");
CREATE INDEX "AvailabilityBlock_listingId_startDate_endDate_idx" ON "AvailabilityBlock"("listingId", "startDate", "endDate");
CREATE INDEX "Booking_listingId_status_checkIn_checkOut_idx" ON "Booking"("listingId", "status", "checkIn", "checkOut");
CREATE INDEX "Booking_guestId_status_idx" ON "Booking"("guestId", "status");
CREATE INDEX "Review_listingId_rating_idx" ON "Review"("listingId", "rating");
CREATE INDEX "AuditLog_entityType_entityId_createdAt_idx" ON "AuditLog"("entityType", "entityId", "createdAt");
