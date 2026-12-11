import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { Pool } from 'pg';
import type {
  ActivityLog,
  Agent,
  City,
  Inquiry,
  MediaAsset,
  Property,
  SiteSettings,
  Testimonial,
  UploadedFileBlob,
  UserPermission,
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

export type SuperAdminUsername = 'Abdikhabbir' | 'Mohamed';

export const ALL_USER_PERMISSIONS: UserPermission[] = [
  'properties',
  'agents',
  'cities',
  'inquiries',
  'media',
  'testimonials',
  'reports',
];

export interface StoredAdminAccount {
  username: SuperAdminUsername;
  displayName: string;
  role: 'Super Administrator';
  passwordHash: string | null;
  passwordSalt: string | null; // retained only for legacy scrypt verification migration
  sessionVersion: number;
  lastLoginAt: string | null;
}

export interface StoredManagedUser {
  id: string;
  username: string;
  displayName: string;
  email: string;
  role: 'user';
  permissions: UserPermission[];
  passwordHash: string;
  sessionVersion: number;
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  createdBy: string;
}

export interface DatabaseState {
  admins: Record<SuperAdminUsername, StoredAdminAccount>;
  users: StoredManagedUser[];
  settings: SiteSettings;
  cities: City[];
  agents: Agent[];
  properties: Property[];
  testimonials: Testimonial[];
  inquiries: Inquiry[];
  media: MediaAsset[];
  uploadedFiles: Record<string, UploadedFileBlob>;
  activities: ActivityLog[];
}

const DATA_DIR = process.env['DATA_DIR']?.trim()
  ? path.resolve(process.env['DATA_DIR'].trim())
  : path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'farsamo-db.json');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

const DATABASE_URL = process.env['DATABASE_URL']?.trim() || '';
let pgPool: Pool | null = null;

let dbCache: DatabaseState | null = null;
let writeQueue: Promise<void> = Promise.resolve();

export function isPostgresEnabled(): boolean {
  return Boolean(DATABASE_URL);
}

function getPgPool(): Pool | null {
  if (!DATABASE_URL) return null;
  if (!pgPool) {
    const needsSsl =
      process.env['NODE_ENV'] === 'production' ||
      DATABASE_URL.includes('sslmode=require') ||
      DATABASE_URL.includes('render.com');
    pgPool = new Pool({
      connectionString: DATABASE_URL,
      ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
      max: 5,
    });
  }
  return pgPool;
}

function ensureDirs(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

function normalizeState(raw: Partial<DatabaseState> & { admins?: Record<string, StoredAdminAccount> }): DatabaseState {
  const base = buildInitialState();
  const rawAdmins: Record<string, StoredAdminAccount> = raw.admins || {};

  // Seamless migration from earlier 'Abdikhabir' spelling to canonical 'Abdikhabbir'
  const legacyAbdikhabir = rawAdmins['Abdikhabbir'] || rawAdmins['Abdikhabir'];
  const existingMohamed = rawAdmins['Mohamed'];

  const admins: Record<SuperAdminUsername, StoredAdminAccount> = {
    Abdikhabbir: legacyAbdikhabir
      ? {
          ...legacyAbdikhabir,
          username: 'Abdikhabbir',
          displayName:
            legacyAbdikhabir.displayName === 'Abdikhabir' ? 'Abdikhabbir' : legacyAbdikhabir.displayName || 'Abdikhabbir',
          role: 'Super Administrator',
          sessionVersion: legacyAbdikhabir.sessionVersion || 1,
        }
      : base.admins.Abdikhabbir,
    Mohamed: existingMohamed
      ? {
          ...existingMohamed,
          username: 'Mohamed',
          displayName: existingMohamed.displayName || 'Mohamed',
          role: 'Super Administrator',
          sessionVersion: existingMohamed.sessionVersion || 1,
        }
      : base.admins.Mohamed,
  };

  return {
    admins,
    users: Array.isArray(raw.users) ? raw.users : [],
    settings: raw.settings ? { ...base.settings, ...raw.settings } : base.settings,
    cities: Array.isArray(raw.cities) && raw.cities.length > 0 ? raw.cities : base.cities,
    agents: Array.isArray(raw.agents) ? raw.agents : base.agents,
    properties: Array.isArray(raw.properties) ? raw.properties : base.properties,
    testimonials: Array.isArray(raw.testimonials) ? raw.testimonials : base.testimonials,
    inquiries: Array.isArray(raw.inquiries) ? raw.inquiries : base.inquiries,
    media: Array.isArray(raw.media) ? raw.media : base.media,
    uploadedFiles: raw.uploadedFiles && typeof raw.uploadedFiles === 'object' ? raw.uploadedFiles : {},
    activities: Array.isArray(raw.activities) ? raw.activities : base.activities,
  };
}

function buildInitialState(): DatabaseState {
  const cities = structuredClone(INITIAL_CITIES);
  const agents = structuredClone(INITIAL_AGENTS);
  const properties = generateInitialProperties(cities, agents);
  const settings = structuredClone(INITIAL_SETTINGS);
  settings.featuredPropertyIds = properties.filter((p) => p.featured).slice(0, 8).map((p) => p.id);

  return {
    admins: {
      Abdikhabbir: {
        username: 'Abdikhabbir',
        displayName: 'Abdikhabbir',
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
    users: [],
    settings,
    cities,
    agents,
    properties,
    testimonials: structuredClone(INITIAL_TESTIMONIALS),
    inquiries: structuredClone(INITIAL_INQUIRIES),
    media: structuredClone(INITIAL_MEDIA),
    uploadedFiles: {},
    activities: structuredClone(INITIAL_ACTIVITIES),
  };
}

function loadFromFileOrSeed(): DatabaseState {
  ensureDirs();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseState>;
      if (parsed && Array.isArray(parsed.cities) && Array.isArray(parsed.properties) && parsed.admins) {
        return normalizeState(parsed);
      }
    } catch (error) {
      console.error('Failed to parse existing database file, recreating initial seed:', error);
    }
  }
  const seeded = buildInitialState();
  persistSync(seeded);
  return seeded;
}

export async function initDatabase(): Promise<DatabaseState> {
  if (dbCache) return dbCache;

  const pool = getPgPool();
  if (pool) {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS farsamo_store (
          key TEXT PRIMARY KEY,
          payload JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);

      const res = await pool.query<{ payload: Partial<DatabaseState> }>(
        'SELECT payload FROM farsamo_store WHERE key = $1 LIMIT 1',
        ['main'],
      );

      if (res.rows.length > 0 && res.rows[0]?.payload) {
        dbCache = normalizeState(res.rows[0].payload);
        // Restore any stored uploaded binaries to local uploads cache if needed
        ensureDirs();
        for (const blob of Object.values(dbCache.uploadedFiles)) {
          if (blob?.fileName && blob?.base64) {
            const safeName = path.basename(blob.fileName);
            const target = path.resolve(UPLOADS_DIR, safeName);
            if (target.startsWith(UPLOADS_DIR + path.sep) && !fs.existsSync(target)) {
              await fs.promises.writeFile(target, Buffer.from(blob.base64, 'base64'));
            }
          }
        }
        return dbCache;
      }

      // First boot with empty PostgreSQL: seed initial state (or import local seed if present)
      const initial = loadFromFileOrSeed();
      dbCache = initial;
      await pool.query(
        `INSERT INTO farsamo_store (key, payload, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (key) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
        ['main', JSON.stringify(initial)],
      );
      return dbCache;
    } catch (error) {
      console.error('PostgreSQL initialization failed, falling back to local file store:', error);
    }
  }

  dbCache = loadFromFileOrSeed();
  return dbCache;
}

export function getDatabase(): DatabaseState {
  if (dbCache) return dbCache;
  dbCache = loadFromFileOrSeed();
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
    const pool = getPgPool();
    if (pool) {
      try {
        await pool.query(
          `INSERT INTO farsamo_store (key, payload, updated_at)
           VALUES ($1, $2::jsonb, NOW())
           ON CONFLICT (key) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
          ['main', JSON.stringify(snapshot)],
        );
      } catch (err) {
        console.error('Failed to persist state to PostgreSQL:', err);
      }
    }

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

const BCRYPT_ROUNDS = 12;

export async function hashPasswordBcrypt(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPasswordHash(
  password: string,
  storedHash: string,
  legacySalt?: string | null,
): Promise<boolean> {
  if (!storedHash) return false;

  // Modern bcrypt hashes ($2a$, $2b$, $2y$)
  if (storedHash.startsWith('$2')) {
    return bcrypt.compare(password, storedHash);
  }

  // Legacy scrypt fallback for seamless migration of pre-existing hashes
  if (legacySalt) {
    const derived = crypto.scryptSync(password, legacySalt, 64);
    const expected = Buffer.from(storedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }

  return false;
}
