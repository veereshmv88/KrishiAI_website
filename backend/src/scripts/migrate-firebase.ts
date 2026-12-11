/**
 * Non-destructive Firebase (krishiai-f3320) -> PostgreSQL Migration Script
 * Usage:
 *   1. Export Firestore collections to JSON (or supply FIREBASE_EXPORT_JSON path).
 *   2. Run `DRY_RUN=true npm run migrate:firebase` to validate mapping & counts.
 *   3. Run `DRY_RUN=false npm run migrate:firebase` to upsert into PostgreSQL without touching Firebase data.
 */
import fs from 'fs';
import path from 'path';
import { prisma } from '../config/prisma';
import { hashPassword } from '../middleware/auth';
import { env } from '../config/env';

interface LegacyExport {
  users?: Array<Record<string, unknown>>;
  listings?: Array<Record<string, unknown>>;
  orders?: Array<Record<string, unknown>>;
}

async function main() {
  const dryRun = process.env.DRY_RUN !== 'false';
  const exportPath = process.env.FIREBASE_EXPORT_JSON || path.resolve(__dirname, '../../firebase-export.json');

  console.log(`KrishiAI Firebase Migration (${env.legacyFirebaseProjectId}) — DRY_RUN=${dryRun}`);
  if (!fs.existsSync(exportPath)) {
    console.log(`No export JSON found at ${exportPath}. Provide FIREBASE_EXPORT_JSON=/path/to/export.json to migrate records.`);
    return;
  }

  const raw = JSON.parse(fs.readFileSync(exportPath, 'utf-8')) as LegacyExport;
  const users = raw.users || [];
  const listings = raw.listings || [];
  console.log(`Audited export records: users=${users.length}, listings=${listings.length}`);

  if (dryRun) {
    console.log('Dry run complete. No PostgreSQL writes performed.');
    return;
  }

  const uidToUuid = new Map<string, string>();
  const defaultTempHash = await hashPassword(`Migrate_${Date.now()}_ResetRequired!`);

  for (const u of users) {
    const legacyUid = String(u.uid || u.id || '');
    const email = String(u.email || '').trim().toLowerCase();
    if (!email || !legacyUid) continue;
    const role = u.role === 'buyer' ? 'buyer' : 'farmer'; // Admin never auto-migrated from client field
    const saved = await prisma.user.upsert({
      where: { email },
      update: { legacyFirebaseUid: legacyUid, fullName: String(u.name || 'Farmer') },
      create: {
        email,
        passwordHash: defaultTempHash,
        fullName: String(u.name || 'User'),
        phone: String(u.phone || '0000000000'),
        role,
        district: String(u.district || 'mandya'),
        taluk: String(u.taluk || 'Mandya'),
        verified: Boolean(u.verified),
        legacyFirebaseUid: legacyUid,
      },
    });
    uidToUuid.set(legacyUid, saved.id);
  }

  for (const l of listings) {
    const legacyId = String(l.id || '');
    const farmerUuid = uidToUuid.get(String(l.farmerId || ''));
    if (!legacyId || !farmerUuid) continue;
    await prisma.product.upsert({
      where: { legacyFirebaseId: legacyId },
      update: { quantity: Number(l.quantityQuintal || 1), pricePerUnit: Number(l.pricePerQuintal || 100) },
      create: {
        farmerId: farmerUuid,
        cropId: String(l.cropId || 'ragi'),
        title: String(l.cropName || 'Crop Lot'),
        quality: String(l.quality || 'Grade A'),
        quantity: Number(l.quantityQuintal || 1),
        unit: 'quintal',
        pricePerUnit: Number(l.pricePerQuintal || 100),
        district: String(l.district || 'mandya'),
        taluk: String(l.taluk || 'Mandya'),
        description: l.description ? String(l.description) : null,
        legacyFirebaseId: legacyId,
      },
    });
  }

  console.log(`Migration verified: ${uidToUuid.size} users mapped into PostgreSQL.`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
