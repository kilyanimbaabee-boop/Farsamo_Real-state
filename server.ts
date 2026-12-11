import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import type {
  AdminOverviewStats,
  AdminProfile,
  Agent,
  AuthUser,
  City,
  ManagedUser,
  MediaAsset,
  Property,
  PropertyCategory,
  Testimonial,
  UserPermission,
  UserRole,
} from './src/shared/types.ts';
import {
  ALL_USER_PERMISSIONS,
  UPLOADS_DIR,
  getDatabase,
  hashPasswordBcrypt,
  initDatabase,
  isPostgresEnabled,
  logActivity,
  saveDatabase,
  verifyPasswordHash,
  type StoredManagedUser,
  type SuperAdminUsername,
} from './server/store.ts';
import { CATEGORIES } from './server/seedData.ts';

dotenv.config();

const PORT = Number(process.env['PORT']) || 3000;
const JWT_SECRET =
  process.env['JWT_SECRET']?.trim() ||
  process.env['SESSION_SECRET']?.trim() ||
  crypto.randomBytes(32).toString('hex');

interface JwtTokenPayload extends jwt.JwtPayload {
  sub: string;
  username: string;
  role: UserRole;
  sessionVersion: number;
  jti: string;
}

interface AuthedRequest extends Request {
  authUser?: AuthUser;
  tokenJti?: string;
}

const revokedTokens = new Set<string>();
const failedLoginMap = new Map<string, { count: number; lockUntil: number; firstAttemptAt: number }>();

const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const JWT_EXPIRES_IN = '8h';

function buildAllowedOrigins(): Set<string> {
  const origins = new Set<string>([
    'https://kilyanimbaabee-boop.github.io',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ]);

  const appUrl = process.env['APP_URL']?.trim();
  if (appUrl && appUrl !== 'MY_APP_URL') {
    try {
      origins.add(new URL(appUrl).origin);
    } catch {
      // ignore invalid URL
    }
  }

  const extra = process.env['CORS_ORIGINS']?.trim();
  if (extra) {
    for (const part of extra.split(',')) {
      const cleaned = part.trim().replace(/\/+$/, '');
      if (cleaned) origins.add(cleaned);
    }
  }

  return origins;
}

function signJwtToken(claims: {
  sub: string;
  username: string;
  role: UserRole;
  sessionVersion: number;
}): string {
  const jti = crypto.randomBytes(16).toString('hex');
  return jwt.sign(
    {
      sub: claims.sub,
      username: claims.username,
      role: claims.role,
      sessionVersion: claims.sessionVersion,
      jti,
    },
    JWT_SECRET,
    { algorithm: 'HS256', expiresIn: JWT_EXPIRES_IN },
  );
}

function resolveCanonicalAdmin(input: string): SuperAdminUsername | null {
  const clean = input.trim().toLowerCase();
  if (clean === 'abdikhabbir' || clean === 'abdikhabir') return 'Abdikhabbir';
  if (clean === 'mohamed') return 'Mohamed';
  return null;
}

function verifyJwtSession(token: string): { authUser: AuthUser; jti: string } | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }) as JwtTokenPayload;
    if (!decoded || !decoded.jti || !decoded.username || !decoded.role) return null;
    if (revokedTokens.has(decoded.jti)) return null;

    const db = getDatabase();

    if (decoded.role === 'super_admin') {
      const canonical = resolveCanonicalAdmin(decoded.username);
      if (!canonical) return null;
      const admin = db.admins[canonical];
      if (!admin || admin.sessionVersion !== decoded.sessionVersion) return null;

      return {
        jti: decoded.jti,
        authUser: {
          username: canonical,
          displayName: admin.displayName,
          role: 'super_admin',
          roleLabel: 'Super Administrator',
          permissions: [...ALL_USER_PERMISSIONS],
          isSuperAdmin: true,
          lastLoginAt: admin.lastLoginAt,
        },
      };
    }

    if (decoded.role === 'user') {
      const user = db.users.find((u) => u.id === decoded.sub || u.username.toLowerCase() === decoded.username.toLowerCase());
      if (!user || !user.active || user.sessionVersion !== decoded.sessionVersion) return null;

      return {
        jti: decoded.jti,
        authUser: {
          username: user.username,
          displayName: user.displayName,
          role: 'user',
          roleLabel: 'Standard User',
          permissions: user.permissions.filter((p) => ALL_USER_PERMISSIONS.includes(p)),
          isSuperAdmin: false,
          lastLoginAt: user.lastLoginAt,
        },
      };
    }

    return null;
  } catch {
    return null;
  }
}

function getEnvAdminPassword(username: SuperAdminUsername): string | undefined {
  if (username === 'Abdikhabbir') {
    const val = process.env['ADMIN_ABDIKHABBIR_PASSWORD'] || process.env['ADMIN_ABDIKHABIR_PASSWORD'];
    return val && val.trim().length > 0 ? val.trim() : undefined;
  }
  const val = process.env['ADMIN_MOHAMED_PASSWORD'];
  return val && val.trim().length > 0 ? val.trim() : undefined;
}

function isAdminConfigured(username: SuperAdminUsername): boolean {
  if (getEnvAdminPassword(username)) return true;
  const db = getDatabase();
  const acct = db.admins[username];
  return Boolean(acct?.passwordHash);
}

function getClientKey(req: Request, username: string): string {
  const forwarded = req.headers['x-forwarded-for'];
  const ip = typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : req.ip || 'unknown';
  return `${username.toLowerCase()}::${ip}`;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please log in to the Admin Office.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const verified = verifyJwtSession(token);
  if (!verified) {
    res.status(401).json({ error: 'Invalid or expired session token. Please log in again.' });
    return;
  }
  req.authUser = verified.authUser;
  req.tokenJti = verified.jti;
  next();
}

function requireSuperAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || !req.authUser.isSuperAdmin || req.authUser.role !== 'super_admin') {
    res.status(403).json({
      error: 'Super Administrator privileges (Abdikhabbir or Mohamed) are required for this action.',
    });
    return;
  }
  next();
}

function requireAnyPermission(...allowed: UserPermission[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (req.authUser.isSuperAdmin) {
      next();
      return;
    }
    const hasPerm = allowed.some((perm) => req.authUser!.permissions.includes(perm));
    if (!hasPerm) {
      res.status(403).json({
        error: `Access denied. Your account does not have permission (${allowed.join(' / ')}).`,
      });
      return;
    }
    next();
  };
}

function sanitizeSvg(rawSvg: string): string {
  return rawSvg
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

function isSafeString(val: unknown, maxLen = 500): val is string {
  return typeof val === 'string' && val.trim().length > 0 && val.length <= maxLen;
}

function sanitizePermissions(input: unknown): UserPermission[] {
  if (!Array.isArray(input)) return [];
  const validSet = new Set<UserPermission>(ALL_USER_PERMISSIONS);
  const result: UserPermission[] = [];
  for (const item of input) {
    if (typeof item === 'string' && validSet.has(item as UserPermission) && !result.includes(item as UserPermission)) {
      result.push(item as UserPermission);
    }
  }
  return result;
}

function toPublicManagedUser(u: StoredManagedUser): ManagedUser {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    email: u.email,
    role: 'user',
    permissions: u.permissions,
    active: u.active,
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt,
    createdBy: u.createdBy,
  };
}

function buildAdminProfiles(): AdminProfile[] {
  const db = getDatabase();
  return (['Abdikhabbir', 'Mohamed'] as const).map((username) => {
    const a = db.admins[username];
    return {
      username,
      displayName: a.displayName,
      role: a.role,
      hasPasswordSet: isAdminConfigured(username),
      lastLoginAt: a.lastLoginAt,
    };
  });
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function startServer() {
  await initDatabase();

  const app = express();
  app.set('trust proxy', 1);

  const allowedOrigins = buildAllowedOrigins();
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        const normalized = origin.replace(/\/+$/, '');
        if (allowedOrigins.has(normalized)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      credentials: false,
      maxAge: 86400,
    }),
  );

  app.use(express.json({ limit: '8mb' }));

  // Health Check endpoint for Render / uptime monitors
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      status: 'healthy',
      service: 'farsamo-real-estate-api',
      database: isPostgresEnabled() ? 'postgresql' : 'json-file',
      timestamp: new Date().toISOString(),
    });
  });

  // Serve uploaded media files safely (disk cache + PostgreSQL/DB binary fallback)
  app.get('/uploads/:filename', (req, res) => {
    const filename = path.basename(String(req.params.filename || ''));
    if (!/^[a-zA-Z0-9_.\-]+$/.test(filename)) {
      res.status(400).json({ error: 'Invalid filename' });
      return;
    }

    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

    const resolved = path.resolve(UPLOADS_DIR, filename);
    if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
      res.sendFile(resolved);
      return;
    }

    const db = getDatabase();
    const storedBlob = db.uploadedFiles[filename];
    if (storedBlob && storedBlob.base64) {
      const buffer = Buffer.from(storedBlob.base64, 'base64');
      res.setHeader('Content-Type', storedBlob.mimeType || 'application/octet-stream');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.send(buffer);
      return;
    }

    res.status(404).json({ error: 'File not found' });
  });

  // ---------------------------------------------------------------------------
  // PUBLIC ROUTES
  // ---------------------------------------------------------------------------
  app.get('/api/public/bootstrap', (_req, res) => {
    const db = getDatabase();
    const activeProps = db.properties.filter((p) => p.status === 'active');

    const cityStatsMap = new Map<string, { total: number; rent: number; sale: number }>();
    for (const prop of activeProps) {
      const current = cityStatsMap.get(prop.citySlug) || { total: 0, rent: 0, sale: 0 };
      current.total += 1;
      if (prop.purpose === 'rent') current.rent += 1;
      else current.sale += 1;
      cityStatsMap.set(prop.citySlug, current);
    }

    const cities = db.cities.map((city) => ({
      ...city,
      counts: cityStatsMap.get(city.slug) || { total: 0, rent: 0, sale: 0 },
    }));

    const featuredIds = new Set(db.settings.featuredPropertyIds);
    let featuredProperties = activeProps.filter((p) => featuredIds.has(p.id) || p.featured);
    if (featuredProperties.length < 6) {
      featuredProperties = activeProps.slice(0, 8);
    } else {
      featuredProperties = featuredProperties.slice(0, 8);
    }

    const latestProperties = [...activeProps]
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      .slice(0, 6);

    const rentProperties = activeProps.filter((p) => p.purpose === 'rent').slice(0, 6);
    const saleProperties = activeProps.filter((p) => p.purpose === 'sale').slice(0, 6);

    const agentCountMap = new Map<string, number>();
    for (const p of activeProps) {
      agentCountMap.set(p.agentId, (agentCountMap.get(p.agentId) || 0) + 1);
    }

    const agents = db.agents
      .filter((a) => a.active)
      .map((a) => ({
        ...a,
        propertyCount: agentCountMap.get(a.id) || 0,
      }));

    res.json({
      settings: db.settings,
      cities,
      agents,
      testimonials: db.testimonials.filter((t) => t.published),
      featuredProperties,
      latestProperties,
      rentProperties,
      saleProperties,
      categories: CATEGORIES,
      totalActiveCount: activeProps.length,
    });
  });

  app.get('/api/public/properties', (req, res) => {
    const db = getDatabase();
    const q = String(req.query['q'] || '').trim().toLowerCase();
    const city = String(req.query['city'] || '').trim().toLowerCase();
    const district = String(req.query['district'] || '').trim().toLowerCase();
    const purpose = String(req.query['purpose'] || '').trim().toLowerCase();
    const category = String(req.query['category'] || '').trim();
    const agentId = String(req.query['agentId'] || '').trim();
    const furnished = String(req.query['furnished'] || '').trim().toLowerCase();
    const featured = String(req.query['featured'] || '').trim().toLowerCase();
    const includeInactive = String(req.query['includeAllStatuses'] || '') === 'true';
    const minPrice = Number(req.query['minPrice'] || 0);
    const maxPrice = Number(req.query['maxPrice'] || 0);
    const minBeds = Number(req.query['minBeds'] || 0);
    const minBaths = Number(req.query['minBaths'] || 0);
    const minSize = Number(req.query['minSize'] || 0);
    const maxSize = Number(req.query['maxSize'] || 0);
    const sort = String(req.query['sort'] || 'newest');
    const page = Math.max(1, Number(req.query['page'] || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query['limit'] || 12)));

    let items = db.properties.filter((p) => (includeInactive ? true : p.status === 'active'));

    if (q) {
      items = items.filter(
        (p) =>
          p.titleSo.toLowerCase().includes(q) ||
          p.titleEn.toLowerCase().includes(q) ||
          p.cityName.toLowerCase().includes(q) ||
          p.district.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.descriptionSo.toLowerCase().includes(q) ||
          p.descriptionEn.toLowerCase().includes(q),
      );
    }
    if (city) {
      items = items.filter((p) => p.citySlug.toLowerCase() === city || p.cityName.toLowerCase() === city);
    }
    if (district) {
      items = items.filter((p) => p.district.toLowerCase() === district);
    }
    if (purpose === 'rent' || purpose === 'sale') {
      items = items.filter((p) => p.purpose === purpose);
    }
    if (category) {
      items = items.filter((p) => p.category.toLowerCase() === category.toLowerCase());
    }
    if (agentId) {
      items = items.filter((p) => p.agentId === agentId);
    }
    if (furnished === 'true' || furnished === 'false') {
      const flag = furnished === 'true';
      items = items.filter((p) => p.furnished === flag);
    }
    if (featured === 'true') {
      items = items.filter((p) => p.featured);
    }
    if (!Number.isNaN(minPrice) && minPrice > 0) {
      items = items.filter((p) => p.price >= minPrice);
    }
    if (!Number.isNaN(maxPrice) && maxPrice > 0) {
      items = items.filter((p) => p.price <= maxPrice);
    }
    if (!Number.isNaN(minBeds) && minBeds > 0) {
      items = items.filter((p) => p.bedrooms >= minBeds);
    }
    if (!Number.isNaN(minBaths) && minBaths > 0) {
      items = items.filter((p) => p.bathrooms >= minBaths);
    }
    if (!Number.isNaN(minSize) && minSize > 0) {
      items = items.filter((p) => p.sizeSqm >= minSize);
    }
    if (!Number.isNaN(maxSize) && maxSize > 0) {
      items = items.filter((p) => p.sizeSqm <= maxSize);
    }

    if (sort === 'price_asc') {
      items.sort((a, b) => a.price - b.price);
    } else if (sort === 'price_desc') {
      items.sort((a, b) => b.price - a.price);
    } else if (sort === 'views') {
      items.sort((a, b) => b.views - a.views);
    } else {
      items.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
    }

    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const paged = items.slice((safePage - 1) * limit, safePage * limit);

    res.json({
      items: paged,
      total,
      page: safePage,
      limit,
      totalPages,
    });
  });

  app.get('/api/public/properties/:id', async (req, res) => {
    const db = getDatabase();
    const id = String(req.params.id || '');
    const prop = db.properties.find((p) => p.id === id);
    if (!prop) {
      res.status(404).json({ error: 'Property not found' });
      return;
    }

    prop.views += 1;
    void saveDatabase();

    const agent = db.agents.find((a) => a.id === prop.agentId) || db.agents[0] || null;
    const similar = db.properties
      .filter(
        (p) =>
          p.id !== prop.id &&
          p.status === 'active' &&
          (p.citySlug === prop.citySlug || p.category === prop.category) &&
          p.purpose === prop.purpose,
      )
      .slice(0, 4);

    res.json({
      property: prop,
      agent,
      similar,
    });
  });

  app.post('/api/public/inquiries', async (req, res) => {
    const { propertyId, propertyTitle, customerName, customerPhone, customerEmail, message } = req.body || {};
    if (!isSafeString(customerName, 120) || !isSafeString(customerPhone, 40) || !isSafeString(message, 2000)) {
      res.status(400).json({ error: 'Name, phone number, and message are required.' });
      return;
    }
    const db = getDatabase();
    const inquiry = {
      id: `inq-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      propertyId: typeof propertyId === 'string' ? propertyId.slice(0, 128) : '',
      propertyTitle: typeof propertyTitle === 'string' ? propertyTitle.slice(0, 200) : 'General Inquiry',
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerEmail: typeof customerEmail === 'string' ? customerEmail.trim().slice(0, 120) : '',
      message: message.trim(),
      status: 'new' as const,
      createdAt: new Date().toISOString(),
    };
    db.inquiries.unshift(inquiry);
    logActivity('Visitor', 'Submitted customer inquiry', inquiry.propertyTitle || 'General Inquiry');
    await saveDatabase();
    res.status(201).json({ inquiry });
  });

  // ---------------------------------------------------------------------------
  // AUTH ROUTES (Super Admins: Abdikhabbir & Mohamed + Managed Ordinary Users)
  // Zero public self-registration
  // ---------------------------------------------------------------------------
  app.get('/api/auth/status', (_req, res) => {
    const abdikhabbirSet = isAdminConfigured('Abdikhabbir');
    const mohamedSet = isAdminConfigured('Mohamed');
    res.json({
      needsInitialSetup: !abdikhabbirSet || !mohamedSet,
      admins: buildAdminProfiles(),
      database: isPostgresEnabled() ? 'postgresql' : 'json-file',
    });
  });

  app.post('/api/auth/bootstrap', async (req, res) => {
    const abdikhabbirSet = isAdminConfigured('Abdikhabbir');
    const mohamedSet = isAdminConfigured('Mohamed');
    if (abdikhabbirSet && mohamedSet) {
      res.status(403).json({ error: 'Administrator accounts are already initialized.' });
      return;
    }

    const body = req.body || {};
    const abdikhabbirPassword = body.abdikhabbirPassword ?? body.abdikhabirPassword;
    const mohamedPassword = body.mohamedPassword;

    if (!abdikhabbirSet && (!isSafeString(abdikhabbirPassword, 128) || abdikhabbirPassword.trim().length < 8)) {
      res.status(400).json({ error: 'Abdikhabbir password must be at least 8 characters.' });
      return;
    }
    if (!mohamedSet && (!isSafeString(mohamedPassword, 128) || mohamedPassword.trim().length < 8)) {
      res.status(400).json({ error: 'Mohamed password must be at least 8 characters.' });
      return;
    }

    const db = getDatabase();
    if (!abdikhabbirSet && typeof abdikhabbirPassword === 'string') {
      db.admins.Abdikhabbir.passwordHash = await hashPasswordBcrypt(abdikhabbirPassword.trim());
      db.admins.Abdikhabbir.passwordSalt = null;
    }
    if (!mohamedSet && typeof mohamedPassword === 'string') {
      db.admins.Mohamed.passwordHash = await hashPasswordBcrypt(mohamedPassword.trim());
      db.admins.Mohamed.passwordSalt = null;
    }

    logActivity('Security', 'Initialized Super Administrator credentials (bcrypt)', 'Abdikhabbir & Mohamed');
    await saveDatabase();

    res.json({
      ok: true,
      admins: buildAdminProfiles(),
    });
  });

  app.post('/api/auth/login', async (req, res) => {
    const { username, password } = req.body || {};
    if (!isSafeString(username, 64) || !isSafeString(password, 128)) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const cleanUsername = username.trim();
    const canonicalAdmin = resolveCanonicalAdmin(cleanUsername);
    const key = getClientKey(req, canonicalAdmin || cleanUsername);
    const attempt = failedLoginMap.get(key);

    if (attempt && attempt.lockUntil > Date.now()) {
      const waitMinutes = Math.ceil((attempt.lockUntil - Date.now()) / 60000);
      res.status(429).json({
        error: `Too many failed login attempts. Try again in ${waitMinutes} minute(s).`,
      });
      return;
    }

    const db = getDatabase();

    const recordFailedAttempt = () => {
      const now = Date.now();
      const withinWindow = attempt && now - attempt.firstAttemptAt < LOCK_DURATION_MS;
      const nextCount = withinWindow ? attempt.count + 1 : 1;
      failedLoginMap.set(key, {
        count: nextCount,
        firstAttemptAt: withinWindow ? attempt.firstAttemptAt : now,
        lockUntil: nextCount >= MAX_LOGIN_ATTEMPTS ? now + LOCK_DURATION_MS : 0,
      });
      const remaining = Math.max(0, MAX_LOGIN_ATTEMPTS - nextCount);
      res.status(401).json({
        error:
          remaining > 0
            ? `Invalid credentials. ${remaining} attempt(s) remaining.`
            : 'Account temporarily locked for 15 minutes due to repeated failed logins.',
      });
    };

    // 1. Check Authorized Super Administrators (Abdikhabbir & Mohamed)
    if (canonicalAdmin) {
      const adminAcct = db.admins[canonicalAdmin];
      const envPass = getEnvAdminPassword(canonicalAdmin);
      let valid = false;

      if (envPass) {
        const a = Buffer.from(password.trim(), 'utf8');
        const b = Buffer.from(envPass, 'utf8');
        valid = a.length === b.length && crypto.timingSafeEqual(a, b);
      } else if (adminAcct.passwordHash) {
        valid = await verifyPasswordHash(password.trim(), adminAcct.passwordHash, adminAcct.passwordSalt);
        // Transparently upgrade legacy scrypt hash to bcrypt on valid sign-in
        if (valid && !adminAcct.passwordHash.startsWith('$2')) {
          adminAcct.passwordHash = await hashPasswordBcrypt(password.trim());
          adminAcct.passwordSalt = null;
        }
      } else {
        res.status(403).json({ error: 'Administrator passwords have not been claimed yet.' });
        return;
      }

      if (!valid) {
        recordFailedAttempt();
        return;
      }

      failedLoginMap.delete(key);
      adminAcct.lastLoginAt = new Date().toISOString();
      logActivity(canonicalAdmin, 'Signed into Admin Office', 'Super Administrator Session');
      await saveDatabase();

      const token = signJwtToken({
        sub: `admin:${canonicalAdmin}`,
        username: canonicalAdmin,
        role: 'super_admin',
        sessionVersion: adminAcct.sessionVersion,
      });

      const authUser: AuthUser = {
        username: canonicalAdmin,
        displayName: adminAcct.displayName,
        role: 'super_admin',
        roleLabel: 'Super Administrator',
        permissions: [...ALL_USER_PERMISSIONS],
        isSuperAdmin: true,
        lastLoginAt: adminAcct.lastLoginAt,
      };

      res.json({
        token,
        user: authUser,
        admin: {
          username: canonicalAdmin,
          displayName: adminAcct.displayName,
          role: adminAcct.role,
          lastLoginAt: adminAcct.lastLoginAt,
        },
      });
      return;
    }

    // 2. Check Ordinary User accounts created by Super Administrators
    const managedUser = db.users.find((u) => u.username.toLowerCase() === cleanUsername.toLowerCase());
    if (!managedUser) {
      recordFailedAttempt();
      return;
    }

    if (!managedUser.active) {
      res.status(403).json({ error: 'This user account has been deactivated by a Super Administrator.' });
      return;
    }

    const validUserPass = await verifyPasswordHash(password.trim(), managedUser.passwordHash);
    if (!validUserPass) {
      recordFailedAttempt();
      return;
    }

    failedLoginMap.delete(key);
    managedUser.lastLoginAt = new Date().toISOString();
    logActivity(managedUser.username, 'Signed into Admin Office', 'Standard User Session');
    await saveDatabase();

    const token = signJwtToken({
      sub: managedUser.id,
      username: managedUser.username,
      role: 'user',
      sessionVersion: managedUser.sessionVersion,
    });

    const authUser: AuthUser = {
      username: managedUser.username,
      displayName: managedUser.displayName,
      role: 'user',
      roleLabel: 'Standard User',
      permissions: managedUser.permissions,
      isSuperAdmin: false,
      lastLoginAt: managedUser.lastLoginAt,
    };

    res.json({
      token,
      user: authUser,
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.authUser });
  });

  app.post('/api/auth/logout', requireAuth, async (req: AuthedRequest, res) => {
    if (req.tokenJti) {
      revokedTokens.add(req.tokenJti);
    }
    logActivity(req.authUser!.username, 'Logged out of Admin Office', req.authUser!.roleLabel);
    await saveDatabase();
    res.json({ ok: true });
  });

  app.post('/api/auth/change-password', requireAuth, requireSuperAdmin, async (req: AuthedRequest, res) => {
    const { currentPassword, newPassword, targetUsername } = req.body || {};
    const target = resolveCanonicalAdmin(targetUsername || req.authUser!.username);
    if (!target) {
      res.status(400).json({ error: 'Invalid administrator account.' });
      return;
    }
    if (!isSafeString(newPassword, 128) || newPassword.trim().length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }
    if (getEnvAdminPassword(target)) {
      res.status(400).json({ error: `Password for ${target} is managed by server environment configuration.` });
      return;
    }

    const db = getDatabase();
    const actingUsername = resolveCanonicalAdmin(req.authUser!.username);
    if (!actingUsername) {
      res.status(403).json({ error: 'Super Administrator session required.' });
      return;
    }

    const actingAcct = db.admins[actingUsername];
    const actingEnvPass = getEnvAdminPassword(actingUsername);
    if (!isSafeString(currentPassword, 128)) {
      res.status(400).json({ error: 'Current password verification is required.' });
      return;
    }

    let verified = false;
    if (actingEnvPass) {
      const a = Buffer.from(currentPassword.trim());
      const b = Buffer.from(actingEnvPass);
      verified = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else if (actingAcct.passwordHash) {
      verified = await verifyPasswordHash(currentPassword.trim(), actingAcct.passwordHash, actingAcct.passwordSalt);
    }

    if (!verified) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const targetAcct = db.admins[target];
    targetAcct.passwordHash = await hashPasswordBcrypt(newPassword.trim());
    targetAcct.passwordSalt = null;
    targetAcct.sessionVersion += 1;

    logActivity(actingUsername, 'Updated administrator password (bcrypt)', target);
    await saveDatabase();

    let freshToken: string | undefined;
    if (target === actingUsername) {
      freshToken = signJwtToken({
        sub: `admin:${target}`,
        username: target,
        role: 'super_admin',
        sessionVersion: targetAcct.sessionVersion,
      });
    }

    res.json({ ok: true, token: freshToken, admins: buildAdminProfiles() });
  });

  // ---------------------------------------------------------------------------
  // PROTECTED ADMIN / OFFICE ROUTES (/api/admin/*)
  // ---------------------------------------------------------------------------
  app.use('/api/admin', requireAuth);

  app.get('/api/admin/overview', (req: AuthedRequest, res) => {
    const db = getDatabase();
    const props = db.properties;

    const categoryMap = new Map<string, number>();
    const cityMap = new Map<string, { cityName: string; slug: string; rent: number; sale: number; total: number }>();

    for (const c of db.cities) {
      cityMap.set(c.slug, { cityName: c.name, slug: c.slug, rent: 0, sale: 0, total: 0 });
    }

    let forSale = 0;
    let forRent = 0;
    let activeListings = 0;
    let soldProperties = 0;
    let rentedProperties = 0;
    let pendingApproval = 0;
    let verifiedProperties = 0;
    let demoProperties = 0;

    for (const p of props) {
      if (p.purpose === 'sale') forSale++;
      else forRent++;

      if (p.status === 'active') activeListings++;
      else if (p.status === 'sold') soldProperties++;
      else if (p.status === 'rented') rentedProperties++;
      else if (p.status === 'pending') pendingApproval++;

      if (p.verificationStatus === 'verified') verifiedProperties++;
      if (p.isDemo) demoProperties++;

      categoryMap.set(p.category, (categoryMap.get(p.category) || 0) + 1);

      const cityEntry = cityMap.get(p.citySlug) || {
        cityName: p.cityName,
        slug: p.citySlug,
        rent: 0,
        sale: 0,
        total: 0,
      };
      cityEntry.total += 1;
      if (p.purpose === 'rent') cityEntry.rent += 1;
      else cityEntry.sale += 1;
      cityMap.set(p.citySlug, cityEntry);
    }

    const totalDistricts = db.cities.reduce((sum, c) => sum + c.districts.length, 0);

    const overview: AdminOverviewStats = {
      totalProperties: props.length,
      forSale,
      forRent,
      activeListings,
      soldProperties,
      rentedProperties,
      pendingApproval,
      verifiedProperties,
      demoProperties,
      totalAgents: db.agents.length,
      activeAgents: db.agents.filter((a) => a.active).length,
      totalCities: db.cities.length,
      totalDistricts,
      totalInquiries: req.authUser!.isSuperAdmin || req.authUser!.permissions.includes('inquiries') ? db.inquiries.length : 0,
      unreadInquiries:
        req.authUser!.isSuperAdmin || req.authUser!.permissions.includes('inquiries')
          ? db.inquiries.filter((i) => i.status === 'new').length
          : 0,
      totalMedia: db.media.length,
      totalUsers: req.authUser!.isSuperAdmin ? db.users.length : undefined,
      categoryBreakdown: Array.from(categoryMap.entries()).map(([category, count]) => ({ category, count })),
      topCities: Array.from(cityMap.values()).sort((a, b) => b.total - a.total).slice(0, 10),
      recentActivities: req.authUser!.isSuperAdmin ? db.activities.slice(0, 15) : [],
      latestProperties: [...props].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 8),
    };

    res.json(overview);
  });

  // Properties CRUD
  app.post('/api/admin/properties', requireAnyPermission('properties'), async (req: AuthedRequest, res) => {
    const body = req.body || {};
    const db = getDatabase();
    const city = db.cities.find((c) => c.slug === body.citySlug) || db.cities[0];
    if (!city) {
      res.status(400).json({ error: 'Please create at least one city before adding properties.' });
      return;
    }
    if (!isSafeString(body.titleSo || body.titleEn, 200)) {
      res.status(400).json({ error: 'Property title is required.' });
      return;
    }

    const price = Number(body.price);
    if (Number.isNaN(price) || price < 0) {
      res.status(400).json({ error: 'Valid USD price is required.' });
      return;
    }

    const agent = db.agents.find((a) => a.id === body.agentId) || db.agents[0];
    const id = `prop-${city.slug}-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;

    const newProp: Property = {
      id,
      titleSo: String(body.titleSo || body.titleEn).trim(),
      titleEn: String(body.titleEn || body.titleSo).trim(),
      price,
      purpose: body.purpose === 'sale' ? 'sale' : 'rent',
      citySlug: city.slug,
      cityName: city.name,
      district: String(body.district || city.districts[0] || 'Central').trim(),
      category: CATEGORIES.includes(body.category) ? (body.category as PropertyCategory) : 'Houses',
      bedrooms: Math.max(0, Number(body.bedrooms || 0)),
      bathrooms: Math.max(0, Number(body.bathrooms || 0)),
      kitchen: String(body.kitchen || 'Modern Fitted Kitchen').trim(),
      parking: Boolean(body.parking),
      parkingSpaces: Math.max(0, Number(body.parkingSpaces || 0)),
      sizeSqm: Math.max(10, Number(body.sizeSqm || 150)),
      furnished: Boolean(body.furnished),
      amenities: Array.isArray(body.amenities) ? body.amenities.map(String) : ['24/7 Security', 'Water Tank'],
      images:
        Array.isArray(body.images) && body.images.length > 0
          ? body.images.map(String)
          : ['/src/assets/images/property_modern_villa_1796972414110.jpg'],
      descriptionSo: String(body.descriptionSo || body.descriptionEn || '').trim(),
      descriptionEn: String(body.descriptionEn || body.descriptionSo || '').trim(),
      agentId: agent?.id || '',
      contactPhone: String(body.contactPhone || agent?.phone || db.settings.contactPhone).trim(),
      whatsappNumber: String(body.whatsappNumber || agent?.whatsapp || db.settings.whatsappNumber).trim(),
      lat: Number.isFinite(Number(body.lat)) ? Number(body.lat) : city.lat,
      lng: Number.isFinite(Number(body.lng)) ? Number(body.lng) : city.lng,
      publishedAt: new Date().toISOString(),
      status: ['active', 'rented', 'sold', 'pending'].includes(body.status) ? body.status : 'active',
      verificationStatus: ['verified', 'pending', 'demo'].includes(body.verificationStatus)
        ? body.verificationStatus
        : 'verified',
      isDemo: Boolean(body.isDemo),
      featured: Boolean(body.featured),
      views: 0,
    };

    db.properties.unshift(newProp);
    if (newProp.featured && !db.settings.featuredPropertyIds.includes(newProp.id)) {
      db.settings.featuredPropertyIds.unshift(newProp.id);
    }

    logActivity(req.authUser!.username, 'Created property listing', newProp.titleEn);
    await saveDatabase();
    res.status(201).json({ property: newProp });
  });

  app.put('/api/admin/properties/:id', requireAnyPermission('properties'), async (req: AuthedRequest, res) => {
    const db = getDatabase();
    const prop = db.properties.find((p) => p.id === req.params.id);
    if (!prop) {
      res.status(404).json({ error: 'Property not found.' });
      return;
    }

    const body = req.body || {};
    if (body.citySlug) {
      const city = db.cities.find((c) => c.slug === body.citySlug);
      if (city) {
        prop.citySlug = city.slug;
        prop.cityName = city.name;
      }
    }
    if (typeof body.titleSo === 'string') prop.titleSo = body.titleSo.trim();
    if (typeof body.titleEn === 'string') prop.titleEn = body.titleEn.trim();
    if (body.price !== undefined && !Number.isNaN(Number(body.price))) prop.price = Math.max(0, Number(body.price));
    if (body.purpose === 'rent' || body.purpose === 'sale') prop.purpose = body.purpose;
    if (typeof body.district === 'string') prop.district = body.district.trim();
    if (CATEGORIES.includes(body.category)) prop.category = body.category;
    if (body.bedrooms !== undefined) prop.bedrooms = Math.max(0, Number(body.bedrooms));
    if (body.bathrooms !== undefined) prop.bathrooms = Math.max(0, Number(body.bathrooms));
    if (typeof body.kitchen === 'string') prop.kitchen = body.kitchen.trim();
    if (typeof body.parking === 'boolean') prop.parking = body.parking;
    if (body.parkingSpaces !== undefined) prop.parkingSpaces = Math.max(0, Number(body.parkingSpaces));
    if (body.sizeSqm !== undefined) prop.sizeSqm = Math.max(1, Number(body.sizeSqm));
    if (typeof body.furnished === 'boolean') prop.furnished = body.furnished;
    if (Array.isArray(body.amenities)) prop.amenities = body.amenities.map(String);
    if (Array.isArray(body.images) && body.images.length > 0) prop.images = body.images.map(String);
    if (typeof body.descriptionSo === 'string') prop.descriptionSo = body.descriptionSo.trim();
    if (typeof body.descriptionEn === 'string') prop.descriptionEn = body.descriptionEn.trim();
    if (typeof body.agentId === 'string') prop.agentId = body.agentId;
    if (typeof body.contactPhone === 'string') prop.contactPhone = body.contactPhone.trim();
    if (typeof body.whatsappNumber === 'string') prop.whatsappNumber = body.whatsappNumber.trim();
    if (body.lat !== undefined && Number.isFinite(Number(body.lat))) prop.lat = Number(body.lat);
    if (body.lng !== undefined && Number.isFinite(Number(body.lng))) prop.lng = Number(body.lng);
    if (['active', 'rented', 'sold', 'pending'].includes(body.status)) prop.status = body.status;
    if (['verified', 'pending', 'demo'].includes(body.verificationStatus)) {
      prop.verificationStatus = body.verificationStatus;
      if (body.verificationStatus === 'verified') prop.isDemo = false;
    }
    if (typeof body.isDemo === 'boolean') prop.isDemo = body.isDemo;
    if (typeof body.featured === 'boolean') {
      prop.featured = body.featured;
      if (body.featured) {
        if (!db.settings.featuredPropertyIds.includes(prop.id)) {
          db.settings.featuredPropertyIds.unshift(prop.id);
        }
      } else {
        db.settings.featuredPropertyIds = db.settings.featuredPropertyIds.filter((fid) => fid !== prop.id);
      }
    }

    logActivity(req.authUser!.username, 'Updated property listing', prop.titleEn);
    await saveDatabase();
    res.json({ property: prop });
  });

  app.delete('/api/admin/properties/:id', requireAnyPermission('properties'), async (req: AuthedRequest, res) => {
    const db = getDatabase();
    const idx = db.properties.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Property not found.' });
      return;
    }
    const [removed] = db.properties.splice(idx, 1);
    db.settings.featuredPropertyIds = db.settings.featuredPropertyIds.filter((id) => id !== removed.id);
    logActivity(req.authUser!.username, 'Deleted property listing', removed.titleEn);
    await saveDatabase();
    res.json({ ok: true });
  });

  // Agents CRUD
  app.get('/api/admin/agents', requireAnyPermission('agents', 'properties'), (_req, res) => {
    const db = getDatabase();
    const counts = new Map<string, number>();
    for (const p of db.properties) {
      counts.set(p.agentId, (counts.get(p.agentId) || 0) + 1);
    }
    res.json({
      agents: db.agents.map((a) => ({ ...a, propertyCount: counts.get(a.id) || 0 })),
    });
  });

  app.post('/api/admin/agents', requireAnyPermission('agents'), async (req: AuthedRequest, res) => {
    const body = req.body || {};
    if (!isSafeString(body.name, 120) || !isSafeString(body.phone, 40)) {
      res.status(400).json({ error: 'Agent full name and phone number are required.' });
      return;
    }
    const db = getDatabase();
    const newAgent: Agent = {
      id: `agent-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      name: body.name.trim(),
      roleSo: String(body.roleSo || 'La-taliyaha Guryaha').trim(),
      roleEn: String(body.roleEn || 'Property Advisor').trim(),
      phone: body.phone.trim(),
      whatsapp: String(body.whatsapp || body.phone).replace(/[^0-9]/g, ''),
      email: String(body.email || 'advisor@farsamorealestate.so').trim(),
      city: String(body.city || 'Mogadishu').trim(),
      bioSo: String(body.bioSo || '').trim(),
      bioEn: String(body.bioEn || '').trim(),
      experienceYears: Math.max(0, Number(body.experienceYears || 3)),
      photoUrl: String(body.photoUrl || '/src/assets/images/agent_somali_executive_1796972417701.jpg'),
      active: body.active !== false,
    };
    db.agents.push(newAgent);
    logActivity(req.authUser!.username, 'Added real estate agent', newAgent.name);
    await saveDatabase();
    res.status(201).json({ agent: newAgent });
  });

  app.put('/api/admin/agents/:id', requireAnyPermission('agents'), async (req: AuthedRequest, res) => {
    const db = getDatabase();
    const agent = db.agents.find((a) => a.id === req.params.id);
    if (!agent) {
      res.status(404).json({ error: 'Agent not found.' });
      return;
    }
    const body = req.body || {};
    if (typeof body.name === 'string') agent.name = body.name.trim();
    if (typeof body.roleSo === 'string') agent.roleSo = body.roleSo.trim();
    if (typeof body.roleEn === 'string') agent.roleEn = body.roleEn.trim();
    if (typeof body.phone === 'string') agent.phone = body.phone.trim();
    if (typeof body.whatsapp === 'string') agent.whatsapp = body.whatsapp.replace(/[^0-9]/g, '');
    if (typeof body.email === 'string') agent.email = body.email.trim();
    if (typeof body.city === 'string') agent.city = body.city.trim();
    if (typeof body.bioSo === 'string') agent.bioSo = body.bioSo.trim();
    if (typeof body.bioEn === 'string') agent.bioEn = body.bioEn.trim();
    if (body.experienceYears !== undefined) agent.experienceYears = Math.max(0, Number(body.experienceYears));
    if (typeof body.photoUrl === 'string') agent.photoUrl = body.photoUrl.trim();
    if (typeof body.active === 'boolean') agent.active = body.active;

    if (Array.isArray(body.assignedPropertyIds)) {
      const assigned = new Set<string>(body.assignedPropertyIds.map(String));
      for (const p of db.properties) {
        if (assigned.has(p.id)) {
          p.agentId = agent.id;
          p.contactPhone = agent.phone;
          p.whatsappNumber = agent.whatsapp;
        }
      }
    }

    logActivity(req.authUser!.username, 'Updated agent profile', agent.name);
    await saveDatabase();
    res.json({ agent });
  });

  app.delete('/api/admin/agents/:id', requireAnyPermission('agents'), async (req: AuthedRequest, res) => {
    const db = getDatabase();
    const idx = db.agents.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Agent not found.' });
      return;
    }
    const [removed] = db.agents.splice(idx, 1);
    const fallback = db.agents[0];
    if (fallback) {
      for (const p of db.properties) {
        if (p.agentId === removed.id) {
          p.agentId = fallback.id;
          p.contactPhone = fallback.phone;
          p.whatsappNumber = fallback.whatsapp;
        }
      }
    }
    logActivity(req.authUser!.username, 'Removed agent', removed.name);
    await saveDatabase();
    res.json({ ok: true });
  });

  // Cities & Districts CRUD
  app.get('/api/admin/cities', requireAnyPermission('cities', 'properties', 'reports'), (_req, res) => {
    const db = getDatabase();
    const counts = new Map<string, { total: number; rent: number; sale: number }>();
    for (const p of db.properties) {
      const c = counts.get(p.citySlug) || { total: 0, rent: 0, sale: 0 };
      c.total += 1;
      if (p.purpose === 'rent') c.rent += 1;
      else c.sale += 1;
      counts.set(p.citySlug, c);
    }
    res.json({
      cities: db.cities.map((c) => ({ ...c, counts: counts.get(c.slug) || { total: 0, rent: 0, sale: 0 } })),
    });
  });

  app.post('/api/admin/cities', requireAnyPermission('cities'), async (req: AuthedRequest, res) => {
    const body = req.body || {};
    if (!isSafeString(body.name, 80)) {
      res.status(400).json({ error: 'City name is required.' });
      return;
    }
    const db = getDatabase();
    const slug = slugify(body.slug || body.name);
    if (db.cities.some((c) => c.slug === slug)) {
      res.status(409).json({ error: 'A city with this slug already exists.' });
      return;
    }
    const newCity: City = {
      id: `city-${slug}-${Date.now()}`,
      name: body.name.trim(),
      nameSo: String(body.nameSo || body.name).trim(),
      slug,
      region: String(body.region || 'Somalia').trim(),
      lat: Number.isFinite(Number(body.lat)) ? Number(body.lat) : 5.1521,
      lng: Number.isFinite(Number(body.lng)) ? Number(body.lng) : 46.1996,
      districts: Array.isArray(body.districts)
        ? body.districts.map((d: unknown) => String(d).trim()).filter(Boolean)
        : ['Central'],
      descriptionSo: String(body.descriptionSo || '').trim(),
      descriptionEn: String(body.descriptionEn || '').trim(),
      featured: Boolean(body.featured),
      imageUrl: String(body.imageUrl || '/src/assets/images/property_modern_villa_1796972414110.jpg'),
    };
    db.cities.push(newCity);
    logActivity(req.authUser!.username, 'Added city', newCity.name);
    await saveDatabase();
    res.status(201).json({ city: newCity });
  });

  app.put('/api/admin/cities/:id', requireAnyPermission('cities'), async (req: AuthedRequest, res) => {
    const db = getDatabase();
    const city = db.cities.find((c) => c.id === req.params.id);
    if (!city) {
      res.status(404).json({ error: 'City not found.' });
      return;
    }
    const body = req.body || {};
    const oldName = city.name;
    if (typeof body.name === 'string' && body.name.trim()) city.name = body.name.trim();
    if (typeof body.nameSo === 'string') city.nameSo = body.nameSo.trim();
    if (typeof body.region === 'string') city.region = body.region.trim();
    if (body.lat !== undefined && Number.isFinite(Number(body.lat))) city.lat = Number(body.lat);
    if (body.lng !== undefined && Number.isFinite(Number(body.lng))) city.lng = Number(body.lng);
    if (Array.isArray(body.districts)) {
      city.districts = body.districts.map((d: unknown) => String(d).trim()).filter(Boolean);
    }
    if (typeof body.descriptionSo === 'string') city.descriptionSo = body.descriptionSo.trim();
    if (typeof body.descriptionEn === 'string') city.descriptionEn = body.descriptionEn.trim();
    if (typeof body.featured === 'boolean') city.featured = body.featured;
    if (typeof body.imageUrl === 'string') city.imageUrl = body.imageUrl.trim();

    if (oldName !== city.name) {
      for (const p of db.properties) {
        if (p.citySlug === city.slug) p.cityName = city.name;
      }
    }

    logActivity(req.authUser!.username, 'Updated city & districts', city.name);
    await saveDatabase();
    res.json({ city });
  });

  app.delete('/api/admin/cities/:id', requireAnyPermission('cities'), async (req: AuthedRequest, res) => {
    const db = getDatabase();
    const idx = db.cities.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'City not found.' });
      return;
    }
    const [removed] = db.cities.splice(idx, 1);
    db.properties = db.properties.filter((p) => p.citySlug !== removed.slug);
    db.settings.popularCitySlugs = db.settings.popularCitySlugs.filter((s) => s !== removed.slug);
    logActivity(req.authUser!.username, 'Deleted city', removed.name);
    await saveDatabase();
    res.json({ ok: true });
  });

  // Inquiries & Customers
  app.get('/api/admin/inquiries', requireAnyPermission('inquiries'), (_req, res) => {
    const db = getDatabase();
    res.json({ inquiries: db.inquiries });
  });

  app.patch('/api/admin/inquiries/:id', requireAnyPermission('inquiries'), async (req: AuthedRequest, res) => {
    const db = getDatabase();
    const inq = db.inquiries.find((i) => i.id === req.params.id);
    if (!inq) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }
    const status = req.body?.status;
    if (status === 'new' || status === 'contacted' || status === 'closed') {
      inq.status = status;
      logActivity(req.authUser!.username, `Marked inquiry as ${status}`, inq.customerName);
      await saveDatabase();
    }
    res.json({ inquiry: inq });
  });

  app.delete('/api/admin/inquiries/:id', requireAnyPermission('inquiries'), async (req: AuthedRequest, res) => {
    const db = getDatabase();
    const idx = db.inquiries.findIndex((i) => i.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }
    const [removed] = db.inquiries.splice(idx, 1);
    logActivity(req.authUser!.username, 'Deleted inquiry', removed.customerName);
    await saveDatabase();
    res.json({ ok: true });
  });

  // Testimonials CRUD
  app.get('/api/admin/testimonials', requireAnyPermission('testimonials'), (_req, res) => {
    const db = getDatabase();
    res.json({ testimonials: db.testimonials });
  });

  app.post('/api/admin/testimonials', requireAnyPermission('testimonials'), async (req: AuthedRequest, res) => {
    const body = req.body || {};
    if (!isSafeString(body.name, 120) || !isSafeString(body.quoteSo || body.quoteEn, 1000)) {
      res.status(400).json({ error: 'Customer name and quote are required.' });
      return;
    }
    const db = getDatabase();
    const item: Testimonial = {
      id: `test-${Date.now()}`,
      name: body.name.trim(),
      roleSo: String(body.roleSo || body.roleEn || 'Macmiil').trim(),
      roleEn: String(body.roleEn || body.roleSo || 'Client').trim(),
      city: String(body.city || 'Mogadishu').trim(),
      quoteSo: String(body.quoteSo || body.quoteEn).trim(),
      quoteEn: String(body.quoteEn || body.quoteSo).trim(),
      rating: Math.min(5, Math.max(1, Number(body.rating || 5))),
      published: body.published !== false,
    };
    db.testimonials.unshift(item);
    logActivity(req.authUser!.username, 'Added testimonial', item.name);
    await saveDatabase();
    res.status(201).json({ testimonial: item });
  });

  app.put('/api/admin/testimonials/:id', requireAnyPermission('testimonials'), async (req: AuthedRequest, res) => {
    const db = getDatabase();
    const item = db.testimonials.find((t) => t.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Testimonial not found.' });
      return;
    }
    const body = req.body || {};
    if (typeof body.name === 'string') item.name = body.name.trim();
    if (typeof body.roleSo === 'string') item.roleSo = body.roleSo.trim();
    if (typeof body.roleEn === 'string') item.roleEn = body.roleEn.trim();
    if (typeof body.city === 'string') item.city = body.city.trim();
    if (typeof body.quoteSo === 'string') item.quoteSo = body.quoteSo.trim();
    if (typeof body.quoteEn === 'string') item.quoteEn = body.quoteEn.trim();
    if (body.rating !== undefined) item.rating = Math.min(5, Math.max(1, Number(body.rating)));
    if (typeof body.published === 'boolean') item.published = body.published;

    logActivity(req.authUser!.username, 'Updated testimonial', item.name);
    await saveDatabase();
    res.json({ testimonial: item });
  });

  app.delete('/api/admin/testimonials/:id', requireAnyPermission('testimonials'), async (req: AuthedRequest, res) => {
    const db = getDatabase();
    const idx = db.testimonials.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Testimonial not found.' });
      return;
    }
    const [removed] = db.testimonials.splice(idx, 1);
    logActivity(req.authUser!.username, 'Deleted testimonial', removed.name);
    await saveDatabase();
    res.json({ ok: true });
  });

  // Website Settings, Branding & Homepage Editor (Mutations strictly Super Admin only!)
  app.get('/api/admin/settings', (_req, res) => {
    const db = getDatabase();
    res.json({ settings: db.settings });
  });

  app.put('/api/admin/settings', requireSuperAdmin, async (req: AuthedRequest, res) => {
    const db = getDatabase();
    const patch = req.body || {};
    const current = db.settings;

    db.settings = {
      ...current,
      ...patch,
      socialLinks: {
        ...current.socialLinks,
        ...(patch.socialLinks && typeof patch.socialLinks === 'object' ? patch.socialLinks : {}),
      },
      navItems: Array.isArray(patch.navItems) ? patch.navItems : current.navItems,
      featuredPropertyIds: Array.isArray(patch.featuredPropertyIds)
        ? patch.featuredPropertyIds.map(String)
        : current.featuredPropertyIds,
      popularCitySlugs: Array.isArray(patch.popularCitySlugs)
        ? patch.popularCitySlugs.map(String)
        : current.popularCitySlugs,
    };

    logActivity(req.authUser!.username, 'Updated website settings & branding', db.settings.siteName);
    await saveDatabase();
    res.json({ settings: db.settings });
  });

  // Media Library
  app.get('/api/admin/media', requireAnyPermission('media', 'properties', 'agents'), (_req, res) => {
    const db = getDatabase();
    res.json({ media: db.media });
  });

  app.post('/api/admin/media', requireAnyPermission('media', 'properties', 'agents'), async (req: AuthedRequest, res) => {
    const { name, category, dataUrl } = req.body || {};
    if (!isSafeString(name, 140) || typeof dataUrl !== 'string') {
      res.status(400).json({ error: 'Image name and file data are required.' });
      return;
    }

    const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif|x-icon|svg\+xml));base64,([A-Za-z0-9+/=]+)$/.exec(
      dataUrl.trim(),
    );
    if (!match) {
      res.status(400).json({ error: 'Unsupported image format. Please upload PNG, JPG, WEBP, GIF, ICO, or SVG.' });
      return;
    }

    const mime = match[1];
    const b64 = match[2];
    let buffer = Buffer.from(b64, 'base64');
    if (buffer.length > 5 * 1024 * 1024) {
      res.status(400).json({ error: 'Image file exceeds 5 MB limit.' });
      return;
    }

    let ext = 'png';
    if (mime === 'image/jpeg' || mime === 'image/jpg') ext = 'jpg';
    else if (mime === 'image/webp') ext = 'webp';
    else if (mime === 'image/gif') ext = 'gif';
    else if (mime === 'image/x-icon') ext = 'ico';
    else if (mime === 'image/svg+xml') {
      ext = 'svg';
      buffer = Buffer.from(sanitizeSvg(buffer.toString('utf8')), 'utf8');
    }

    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }

    const fileName = `farsamo-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
    const targetPath = path.resolve(UPLOADS_DIR, fileName);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload path.' });
      return;
    }

    await fs.promises.writeFile(targetPath, buffer);

    const db = getDatabase();
    db.uploadedFiles[fileName] = {
      fileName,
      mimeType: mime,
      base64: buffer.toString('base64'),
      createdAt: new Date().toISOString(),
    };

    const asset: MediaAsset = {
      id: `media-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      name: name.trim(),
      url: `/uploads/${fileName}`,
      category: ['property', 'agent', 'logo', 'banner', 'other'].includes(category) ? category : 'property',
      sizeBytes: buffer.length,
      uploadedBy: req.authUser!.username,
      createdAt: new Date().toISOString(),
    };

    db.media.unshift(asset);
    logActivity(req.authUser!.username, 'Uploaded media asset', asset.name);
    await saveDatabase();
    res.status(201).json({ asset });
  });

  app.delete('/api/admin/media/:id', requireAnyPermission('media'), async (req: AuthedRequest, res) => {
    const db = getDatabase();
    const idx = db.media.findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Media asset not found.' });
      return;
    }
    const [removed] = db.media.splice(idx, 1);
    if (removed.url.startsWith('/uploads/')) {
      const fileName = path.basename(removed.url);
      delete db.uploadedFiles[fileName];
      const targetPath = path.resolve(UPLOADS_DIR, fileName);
      if (targetPath.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(targetPath)) {
        await fs.promises.unlink(targetPath);
      }
    }
    logActivity(req.authUser!.username, 'Deleted media asset', removed.name);
    await saveDatabase();
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // ORDINARY USER MANAGEMENT & SUPER ADMIN SECURITY (Strictly Super Admin only)
  // ---------------------------------------------------------------------------
  app.get('/api/admin/users', requireSuperAdmin, (_req, res) => {
    const db = getDatabase();
    res.json({
      users: db.users.map(toPublicManagedUser),
      availablePermissions: ALL_USER_PERMISSIONS,
    });
  });

  app.post('/api/admin/users', requireSuperAdmin, async (req: AuthedRequest, res) => {
    const body = req.body || {};
    if (!isSafeString(body.username, 60) || !isSafeString(body.displayName, 100)) {
      res.status(400).json({ error: 'Username and display name are required.' });
      return;
    }
    if (!isSafeString(body.password, 128) || body.password.trim().length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }

    const cleanUsername = body.username.trim();
    if (!/^[a-zA-Z0-9_.\-]{3,40}$/.test(cleanUsername)) {
      res.status(400).json({
        error: 'Username must be 3-40 characters (letters, numbers, dot, underscore, hyphen).',
      });
      return;
    }

    if (resolveCanonicalAdmin(cleanUsername)) {
      res.status(409).json({ error: 'Username is reserved for authorized Super Administrators.' });
      return;
    }

    const db = getDatabase();
    if (db.users.some((u) => u.username.toLowerCase() === cleanUsername.toLowerCase())) {
      res.status(409).json({ error: `Username "${cleanUsername}" already exists.` });
      return;
    }

    const passwordHash = await hashPasswordBcrypt(body.password.trim());
    const permissions = sanitizePermissions(body.permissions);

    const newUser: StoredManagedUser = {
      id: `user-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      username: cleanUsername,
      displayName: body.displayName.trim(),
      email: typeof body.email === 'string' ? body.email.trim().slice(0, 120) : '',
      role: 'user',
      permissions,
      passwordHash,
      sessionVersion: 1,
      active: body.active !== false,
      createdAt: new Date().toISOString(),
      lastLoginAt: null,
      createdBy: req.authUser!.username,
    };

    db.users.unshift(newUser);
    logActivity(req.authUser!.username, 'Created ordinary user account', newUser.username);
    await saveDatabase();
    res.status(201).json({ user: toPublicManagedUser(newUser) });
  });

  app.put('/api/admin/users/:id', requireSuperAdmin, async (req: AuthedRequest, res) => {
    const db = getDatabase();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }

    const body = req.body || {};
    if (typeof body.displayName === 'string' && body.displayName.trim()) {
      user.displayName = body.displayName.trim().slice(0, 100);
    }
    if (typeof body.email === 'string') {
      user.email = body.email.trim().slice(0, 120);
    }
    if (Array.isArray(body.permissions)) {
      user.permissions = sanitizePermissions(body.permissions);
      user.sessionVersion += 1;
    }
    if (typeof body.active === 'boolean') {
      user.active = body.active;
      user.sessionVersion += 1;
    }
    if (typeof body.password === 'string' && body.password.trim().length > 0) {
      if (body.password.trim().length < 8) {
        res.status(400).json({ error: 'Updated password must be at least 8 characters.' });
        return;
      }
      user.passwordHash = await hashPasswordBcrypt(body.password.trim());
      user.sessionVersion += 1;
    }

    logActivity(req.authUser!.username, 'Updated ordinary user permissions/profile', user.username);
    await saveDatabase();
    res.json({ user: toPublicManagedUser(user) });
  });

  app.delete('/api/admin/users/:id', requireSuperAdmin, async (req: AuthedRequest, res) => {
    const db = getDatabase();
    const idx = db.users.findIndex((u) => u.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }
    const [removed] = db.users.splice(idx, 1);
    logActivity(req.authUser!.username, 'Deleted ordinary user account', removed.username);
    await saveDatabase();
    res.json({ ok: true });
  });

  // Security & Admin Accounts info (Super Admin only)
  app.get('/api/admin/security', requireSuperAdmin, (req: AuthedRequest, res) => {
    const db = getDatabase();
    const activeLocks = Array.from(failedLoginMap.entries())
      .filter(([, v]) => v.lockUntil > Date.now())
      .map(([k, v]) => ({ key: k.split('::')[0], lockUntil: new Date(v.lockUntil).toISOString() }));
    res.json({
      currentAdmin: req.authUser!.username,
      admins: buildAdminProfiles(),
      activeLocks,
      recentSecurityLogs: db.activities.slice(0, 30),
    });
  });

  // ---------------------------------------------------------------------------
  // VITE / STATIC SERVING
  // ---------------------------------------------------------------------------
  if (process.env['NODE_ENV'] !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use('/Farsamo-real-state', express.static(distDir));
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Structured JSON error handler
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (err.message?.includes('not allowed by CORS')) {
      res.status(403).json({ error: err.message });
      return;
    }
    console.error('Unhandled API error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `FARSAMO REAL ESTATE server running on http://0.0.0.0:${PORT} (${isPostgresEnabled() ? 'PostgreSQL' : 'JSON Store'})`,
    );
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
