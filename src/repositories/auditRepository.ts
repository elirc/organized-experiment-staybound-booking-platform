/**
 * What this file does:
 * Records workflow events so important state changes have an audit trail for support and debugging.
 * What calls it:
 * src/services/bookingService.ts and src/services/reviewService.ts.
 * What it calls:
 * Prisma audit log writes.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Logging only the success case and losing the actor or entity metadata needed to debug production incidents.
 */
import type { AuditEntityType, Prisma } from "@prisma/client";

import { prisma } from "@/lib/db/prisma";
import type { DbClient } from "@/lib/db/types";

export const auditRepository = {
  log(
    db: DbClient = prisma,
    input: {
      actorId?: string | null;
      entityType: AuditEntityType;
      entityId: string;
      action: string;
      metadata?: Prisma.InputJsonValue;
    },
  ) {
    return db.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        entityType: input.entityType,
        entityId: input.entityId,
        action: input.action,
        metadata: input.metadata,
      },
    });
  },
};

// ⚠️ SENIOR NOTE: Audit logs are only useful if they sit in the same transaction as the state change they describe.
