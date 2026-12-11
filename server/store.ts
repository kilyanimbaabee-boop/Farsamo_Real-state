import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  ActivityLog,
  Agent,
  City,
  Inquiry,
  MediaAsset,
  Property,
  SiteSettings,
  Testimonial,
} from '../src/shared/types.ts';
import {
  INITIAL_ACTIVITIES,
  INITIAL_AGENTS,
  INITIAL_CITIES,
  INITIAL_INQUIRIES,
  INITIAL_MEDIA,
  INITIAL_SETTINGS,
  INITIAL_TESTIMONIALS,
  generateInitialProperties,
} from './seedData.ts';

export interface StoredAdminAccount {
  username: 'Abdikhabir' | 'Mohamed';
  displayName: string;
  role: 'Super Administrator';
  passwordHash: string | null;
  passwordSalt: string | null;
  sessionVersion: number;
  lastLoginAt: string | null;
}

export interface DatabaseState {
  admins: Record<'Abdikhabir' | 'Mohamed', StoredAdminAccount>;
  settings: SiteSettings;
  cities: City[];
  agents: Agent[];
  properties: Property[];
  testimonials: Testimonial[];
  inquiries: Inquiry[];
  media: MediaAsset[];
  activities: ActivityLog[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'farsamo-db.json');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

let dbCache: DatabaseState | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function ensureDirs(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

function buildInitialState(): DatabaseState {
  const cities = structuredClone(INITIAL_CITIES);
  const agents = structuredClone(INITIAL_AGENTS);
  const properties = generateInitialProperties(cities, agents);
  const settings = structuredClone(INITIAL_SETTINGS);
  settings.featuredPropertyIds = properties.filter((p) => p.featured).slice(0, 8).map((p) => p.id);

  return {
    admins: {
      Abdikhabir: {
        username: 'Abdikhabir',
        displayName: 'Abdikhabir',
        role: 'Super Administrator',
        passwordHash: null,
        passwordSalt: null,
        sessionVersion: 1,
        lastLoginAt: null,
      },
      Mohamed: {
        username: 'Mohamed',
        displayName: 'Mohamed',
        role: 'Super Administrator',
        passwordHash: null,
        passwordSalt: null,
        sessionVersion: 1,
        lastLoginAt: null,
      },
    },
    settings,
    cities,
    agents,
    properties,
    testimonials: structuredClone(INITIAL_TESTIMONIALS),
    inquiries: structuredClone(INITIAL_INQUIRIES),
    media: structuredClone(INITIAL_MEDIA),
    activities: structuredClone(INITIAL_ACTIVITIES),
  };
}

export function getDatabase(): DatabaseState {
  if (dbCache) return dbCache;
  ensureDirs();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as DatabaseState;
      if (parsed && Array.isArray(parsed.cities) && Array.isArray(parsed.properties) && parsed.admins) {
        dbCache = parsed;
        return dbCache;
      }
    } catch (error) {
      console.error('Failed to parse existing database file, recreating initial seed:', error);
    }
  }
  dbCache = buildInitialState();
  persistSync(dbCache);
  return dbCache;
}

function persistSync(state: DatabaseState): void {
  ensureDirs();
  const tempFile = `${DB_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(state), 'utf8');
  fs.renameSync(tempFile, DB_FILE);
}

export function saveDatabase(): Promise<void> {
  if (!dbCache) return Promise.resolve();
  const snapshot = dbCache;
  writeQueue = writeQueue.then(async () => {
    ensureDirs();
    const tempFile = `${DB_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    await fs.promises.writeFile(tempFile, JSON.stringify(snapshot), 'utf8');
    await fs.promises.rename(tempFile, DB_FILE);
  });
  return writeQueue;
}

export function logActivity(actor: string, action: string, target: string): void {
  const db = getDatabase();
  db.activities.unshift({
    id: `act-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    actor,
    action,
    target,
    timestamp: new Date().toISOString(),
  });
  if (db.activities.length > 120) {
    db.activities.length = 120;
  }
}

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password: string, storedHash: string, storedSalt: string): boolean {
  const derived = crypto.scryptSync(password, storedSalt, 64);
  const expected = Buffer.from(storedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}
