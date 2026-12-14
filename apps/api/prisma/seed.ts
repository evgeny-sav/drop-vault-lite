// Demo seed: wipes all data and re-creates it on every start (ADR-0014).
// Opening times are relative to "now", so every demo has live drops, drops opening within minutes, and later ones.
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';
import { PrismaClient, type OfferCategory } from '../src/generated/prisma/client.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const SEED_PLAYERS = [
  { username: 'alice', password: 'alice123', displayName: 'Alice' },
  { username: 'bob', password: 'bob123', displayName: 'Bob' },
] as const;

interface OfferSeed {
  name: string;
  category: OfferCategory;
  priceCents: number;
  stock: number;
  /** Opening time relative to seed time (negative = already open). */
  opensIn: number;
}

// Opening schedule shared by both games: 7 live, 4 opening during the demo, 9 later.
const SCHEDULE = [
  -2 * DAY,
  -1 * DAY,
  -6 * HOUR,
  -1 * HOUR,
  -30 * MINUTE,
  -5 * MINUTE,
  -1 * MINUTE,
  2 * MINUTE,
  3 * MINUTE,
  5 * MINUTE,
  10 * MINUTE,
  1 * HOUR,
  3 * HOUR,
  6 * HOUR,
  1 * DAY,
  2 * DAY,
  3 * DAY,
  5 * DAY,
  7 * DAY,
  10 * DAY,
];

const CATALOG: Record<string, Omit<OfferSeed, 'opensIn'>[]> = {
  'Starfall Legends': [
    { name: 'Pouch of 500 Stardust', category: 'CURRENCY_PACK', priceCents: 499, stock: 200 },
    { name: 'Comet Hunter Skin', category: 'SKIN', priceCents: 1299, stock: 20 },
    { name: 'Nebula Starter Bundle', category: 'BUNDLE', priceCents: 1999, stock: 50 },
    { name: 'Chest of 2,500 Stardust', category: 'CURRENCY_PACK', priceCents: 1999, stock: 100 },
    { name: 'Eclipse Warden Skin', category: 'SKIN', priceCents: 1499, stock: 3 },
    { name: 'Vault of 10,000 Stardust', category: 'CURRENCY_PACK', priceCents: 6999, stock: 25 },
    { name: 'Aurora Glider Skin', category: 'SKIN', priceCents: 999, stock: 40 },
    { name: 'Supernova Drop Bundle', category: 'BUNDLE', priceCents: 2999, stock: 20 },
    { name: 'Solar Flare Skin', category: 'SKIN', priceCents: 1199, stock: 10 },
    { name: 'Pouch of 1,200 Stardust', category: 'CURRENCY_PACK', priceCents: 999, stock: 150 },
    { name: 'Constellation Bundle', category: 'BUNDLE', priceCents: 3999, stock: 15 },
    { name: 'Void Walker Skin', category: 'SKIN', priceCents: 1799, stock: 12 },
    { name: 'Galaxy Collector Bundle', category: 'BUNDLE', priceCents: 4999, stock: 8 },
    { name: 'Meteor Rider Skin', category: 'SKIN', priceCents: 1299, stock: 30 },
    { name: 'Chest of 5,000 Stardust', category: 'CURRENCY_PACK', priceCents: 3999, stock: 60 },
    { name: 'Quasar Knight Skin', category: 'SKIN', priceCents: 1599, stock: 18 },
    { name: 'Orbit Weekend Bundle', category: 'BUNDLE', priceCents: 2499, stock: 35 },
    { name: 'Pulsar Pilot Skin', category: 'SKIN', priceCents: 1099, stock: 22 },
    { name: 'Stellar Anniversary Bundle', category: 'BUNDLE', priceCents: 5999, stock: 5 },
    { name: 'Pouch of 250 Stardust', category: 'CURRENCY_PACK', priceCents: 299, stock: 300 },
  ],
  'Iron Harbor': [
    { name: 'Crate of 400 Doubloons', category: 'CURRENCY_PACK', priceCents: 499, stock: 200 },
    { name: 'Rustbelt Captain Skin', category: 'SKIN', priceCents: 1299, stock: 20 },
    { name: 'Dockhand Starter Bundle', category: 'BUNDLE', priceCents: 1499, stock: 50 },
    { name: 'Barrel of 2,000 Doubloons', category: 'CURRENCY_PACK', priceCents: 1999, stock: 100 },
    { name: 'Lighthouse Keeper Skin', category: 'SKIN', priceCents: 1499, stock: 3 },
    { name: 'Hold of 9,000 Doubloons', category: 'CURRENCY_PACK', priceCents: 6999, stock: 25 },
    { name: 'Steam Diver Skin', category: 'SKIN', priceCents: 999, stock: 40 },
    { name: 'Storm Season Bundle', category: 'BUNDLE', priceCents: 2999, stock: 20 },
    { name: 'Copper Corsair Skin', category: 'SKIN', priceCents: 1199, stock: 10 },
    { name: 'Crate of 1,000 Doubloons', category: 'CURRENCY_PACK', priceCents: 999, stock: 150 },
    { name: 'Shipwright Bundle', category: 'BUNDLE', priceCents: 3999, stock: 15 },
    { name: 'Tidebreaker Skin', category: 'SKIN', priceCents: 1799, stock: 12 },
    { name: 'Admiralty Collector Bundle', category: 'BUNDLE', priceCents: 4999, stock: 8 },
    { name: 'Harbor Smuggler Skin', category: 'SKIN', priceCents: 1299, stock: 30 },
    { name: 'Barrel of 4,500 Doubloons', category: 'CURRENCY_PACK', priceCents: 3999, stock: 60 },
    { name: 'Ironclad Engineer Skin', category: 'SKIN', priceCents: 1599, stock: 18 },
    { name: 'Fog Weekend Bundle', category: 'BUNDLE', priceCents: 2499, stock: 35 },
    { name: 'Gearwright Skin', category: 'SKIN', priceCents: 1099, stock: 22 },
    { name: 'Founders Fleet Bundle', category: 'BUNDLE', priceCents: 5999, stock: 5 },
    { name: 'Crate of 200 Doubloons', category: 'CURRENCY_PACK', priceCents: 299, stock: 300 },
  ],
};

async function wipe(prisma: PrismaClient): Promise<void> {
  // FK order: children first.
  await prisma.$transaction([
    prisma.webhookEvent.deleteMany(),
    prisma.order.deleteMany(),
    prisma.reservation.deleteMany(),
    prisma.session.deleteMany(),
    prisma.offer.deleteMany(),
    prisma.game.deleteMany(),
    prisma.player.deleteMany(),
  ]);
}

export async function seed(prisma: PrismaClient, now = new Date()): Promise<void> {
  await wipe(prisma);

  for (const p of SEED_PLAYERS) {
    await prisma.player.create({
      data: {
        username: p.username,
        displayName: p.displayName,
        passwordHash: await bcrypt.hash(p.password, 10),
      },
    });
  }

  for (const [gameName, offers] of Object.entries(CATALOG)) {
    const game = await prisma.game.create({ data: { name: gameName } });
    await prisma.offer.createMany({
      data: offers.map((o, i) => ({
        gameId: game.id,
        name: o.name,
        category: o.category,
        priceCents: o.priceCents,
        currency: 'USD',
        opensAt: new Date(now.getTime() + (SCHEDULE[i] ?? 0)),
        stock: o.stock,
        available: o.stock,
      })),
    });
  }
}

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    await seed(prisma);
    const [games, offers, players] = await Promise.all([
      prisma.game.count(),
      prisma.offer.count(),
      prisma.player.count(),
    ]);
    console.log(`Seeded ${games} games, ${offers} offers, ${players} players`);
  } finally {
    await prisma.$disconnect();
  }
}

// Run only when executed directly (tests import `seed` without side effects).
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
}
