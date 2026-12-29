import "dotenv/config";
import { googleClientId, googleCookie, challengeOptions, verifyGoogle } from "./google";
import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import "express-async-errors";
import helmet from "helmet";
import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { z, ZodError } from "zod";
import {
  db,
  id,
  now,
  createWorkspace,
  ensureDailyPlan,
  ensureTeamOwnerWorkspace,
  dateInZone,
  withDbContext,
  isPostgresBackend,
} from "./db";
import teamRouter, { hashInvite } from "./team";
import { checkPostgresConnection, isPostgresConfigured } from "./postgres";
import {
  configs,
  foreignKeys,
  settingsSchema,
  type Resource,
} from "./validation";

const app = express();
const port = Number(process.env.PORT || 3001);
const preview = process.env.MOMENTUM_PREVIEW === "1";
if (preview && process.env.NODE_ENV === "production")
  throw new Error("Preview sign-in cannot be enabled in production.");
app.disable("x-powered-by");
app.set("trust proxy", 1);
// Production CSP must explicitly allow the browser to reach the Momentum
// Cloud backend. Development leaves CSP off so the preview proxy can work.
const supabaseOrigin = (process.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
app.use(
  helmet({
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    contentSecurityPolicy:
      process.env.NODE_ENV === "production"
        ? {
            directives: {
              ...helmet.contentSecurityPolicy.getDefaultDirectives(),
              "script-src": ["'self'", "https://accounts.google.com/gsi/client"],
              "frame-src": ["'self'", "https://accounts.google.com/gsi/"],
              "connect-src": [
                "https://accounts.google.com/gsi/",
                "'self'",
                ...(supabaseOrigin ? [supabaseOrigin] : []),
              ],
            },
          }
        : false,
  }),
);
app.use(express.json({ limit: "1mb" }));
app.use(withDbContext);
app.use("/api", async (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  res.set("X-Momentum-API", "google-v1");
  next();
});

const hash = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const randomToken = () => randomBytes(32).toString("base64url");
const sessionCookie = "momentum_session";
type UserSession = {
  user_id: string;
  csrf_token: string;
  email: string;
  account_type: "owner" | "team";
  google_only: number;
};
async function getSession(req: Request): Promise<UserSession | undefined> {
  const cookie = (req.headers.cookie || "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${sessionCookie}=`));
  // Preview frames can be cross-site and block cookies. A short-lived bearer is accepted only in explicitly insecure preview mode.
  const bearer =
    preview && req.get("authorization")?.startsWith("Bearer ")
      ? req.get("authorization")!.slice(7)
      : "";
  const token =
    bearer || (cookie ? cookie.slice(sessionCookie.length + 1) : "");
  if (!token) return undefined;
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return undefined;
  return await db
    .prepare(
      `SELECT s.user_id,s.csrf_token,u.email,u.account_type,
         CASE WHEN u.password_hash='!google' THEN 1 ELSE 0 END AS google_only
       FROM auth_sessions s JOIN users u ON u.id=s.user_id
       WHERE s.token_hash=? AND s.expires_at>?
       AND (u.account_type='owner' OR EXISTS (
         SELECT 1 FROM team_members m WHERE m.user_id=u.id AND m.status='active'
       ))`,
    )
    .get(hash(token), Date.now()) as UserSession | undefined;
}
async function setSession(res: Response, userId: string) {
  const token = randomToken();
  const csrf = randomToken();
  const expires = Date.now() + 1000 * 60 * 60 * 24 * 30;
  await db.prepare("DELETE FROM auth_sessions WHERE expires_at<=?").run(Date.now());
  await db.prepare(
    "INSERT INTO auth_sessions(token_hash,user_id,csrf_token,expires_at) VALUES (?,?,?,?)",
  ).run(hash(token), userId, csrf, expires);
  res.cookie(sessionCookie, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 1000 * 60 * 60 * 24 * 30,
  });
  return { csrfToken: csrf, token };
}
async function clearSession(req: Request, res: Response) {
  const cookie = (req.headers.cookie || "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${sessionCookie}=`));
  const bearer =
    preview && req.get("authorization")?.startsWith("Bearer ")
      ? req.get("authorization")!.slice(7)
      : "";
  const token =
    bearer || (cookie ? cookie.slice(sessionCookie.length + 1) : "");
  if (token)
    await db.prepare("DELETE FROM auth_sessions WHERE token_hash=?").run(hash(token));
  res.clearCookie(sessionCookie, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
}
// Small in-memory throttle; put a reverse-proxy rate limiter in front of a production deployment too.
// Reserve an attempt while a request is in flight, but only failed attempts
// consume the window. A team sharing one office IP can sign in successfully.
const attempts = new Map<string, { count: number; expires: number }>();
function authThrottle(req: Request, res: Response, next: NextFunction) {
  const key = req.ip || "unknown";
  let current = attempts.get(key);
  if (!current || current.expires < Date.now()) {
    current = { count: 0, expires: Date.now() + 15 * 60_000 };
    attempts.set(key, current);
  }
  if (current.count >= 12)
    return res
      .status(429)
      .json({ error: "Too many attempts. Please try again later." });
  current.count++;
  const entry = current;
  res.once("finish", () => {
    if (res.statusCode < 400 && attempts.get(key) === entry)
      entry.count = Math.max(0, entry.count - 1);
  });
  return next();
}
async function requireUser(req: Request, res: Response, next: NextFunction) {
  const session = await getSession(req);
  if (!session)
    return res.status(401).json({ error: "Please sign in to continue." });
  if (
    !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
    req.get("x-csrf-token") !== session.csrf_token
  )
    return res
      .status(403)
      .json({ error: "Your session changed. Refresh and try again." });
  res.locals.session = session;
  return next();
}
// Preview-only demo workspace. This MUST NOT use top-level await: Netlify's
// esbuild bundler emits the Function as CommonJS, where module-scope `await` is
// a syntax error ("Top-level await is currently not supported with the cjs
// output format"). It is only invoked by the direct-execution path at the
// bottom of this file, so importing this module from the Netlify Function never
// runs it. Keeping the await inside an async function is CJS-safe.
async function ensurePreviewWorkspace(): Promise<void> {
  if (!preview || isPostgresBackend) return;
  const exists = await db
    .prepare("SELECT id FROM users WHERE email=?")
    .get("preview@momentum.local");
  if (exists) return;
  await createWorkspace(
    id(),
    "preview@momentum.local",
    bcrypt.hashSync(randomToken(), 10),
    "Chisom Ogbonna",
  );
}

// Server-side PostgreSQL connection probe. Uses DATABASE_URL only; it never
// exposes the connection string, and it performs a real write/read round trip
// on an additive metadata table. Fails clearly when the secret is missing.
app.get("/api/pg/health", async (_req, res, next) => {
  if (!isPostgresConfigured()) {
    return res.status(503).json({
      error: "DATABASE_URL is not configured.",
      where: "Server / Netlify environment variables (never a VITE_ variable).",
    });
  }
  try {
    res.set("Cache-Control", "no-store");
    res.json(await checkPostgresConnection("api-pg-health"));
  } catch (error) {
    next(error);
  }
});

app.get("/api/auth/status", async (req, res) => {
  const session = await getSession(req);
  const count = await db.prepare("SELECT COUNT(*) AS count FROM users").get() as {
    count: number;
  };
  res.json({
    authenticated: Boolean(session),
    needsSetup: count.count === 0,
    previewEnabled: preview,
    googleEnabled: process.env.NODE_ENV === "production",
    googleOnly: Boolean(session?.google_only),
    csrfToken: session?.csrf_token || null,
    email: session?.email || null,
    accountType: session?.account_type || null,
    theme: session
      ? (
          await db
            .prepare("SELECT theme FROM settings WHERE user_id=?")
            .get(session.user_id) as { theme: string } | undefined
        )?.theme || "light"
      : null,
  });
});
app.get("/api/auth/google/challenge", (_req, res) => {
  const nonce = randomToken();
  res.cookie(googleCookie, nonce, { ...challengeOptions, maxAge: 3600000 });
  res.json({ nonce, clientId: googleClientId });
});

async function hasAccess(user: { id: string; account_type: string }) {
  return user.account_type !== "team" || Boolean(
    await db.prepare("SELECT 1 FROM team_members WHERE user_id=? AND status='active'").get(user.id),
  );
}

const inviteField = z.string().regex(/^[A-Za-z0-9_-]{20,100}$/).optional();
app.post("/api/auth/google", authThrottle, async (req, res) => {
  const { credential, inviteToken, password } = z.object({
    credential: z.string().min(1).max(8192),
    inviteToken: inviteField,
    password: z.string().max(200).optional(),
  }).strict().parse(req.body);
  const claims = await verifyGoogle(req, credential);
  if (!claims) return res.status(401).json({ error: "Google sign-in expired or failed. Try again." });
  const { sub, email } = claims;
  type Account = { id: string; google_sub: string | null; account_type: string; password_hash: string };
  // A verified subject identifies a returning user even if their email changed.
  const existing = (await db.prepare(
    "SELECT id,google_sub,account_type,password_hash FROM users WHERE google_sub=?",
  ).get(sub) ?? await db.prepare(
    "SELECT id,google_sub,account_type,password_hash FROM users WHERE lower(email)=?",
  ).get(email)) as Account | undefined;
  if (existing) {
    if (inviteToken) return res.status(409).json({ error: "This email already has a Momentum account." });
    if (!(await hasAccess(existing)) || (existing.google_sub && existing.google_sub !== sub))
      return res.status(403).json({ error: "This account is unavailable." });
    if (!existing.google_sub) {
      if (!password) return res.json({ linkEmail: email });
      if (!(await bcrypt.compare(password, existing.password_hash)))
        return res.status(401).json({ error: "Incorrect password." });
      const linked = await db.prepare(
        "UPDATE users SET google_sub=? WHERE id=? AND google_sub IS NULL",
      ).run(sub, existing.id);
      if (linked.changes !== 1) return res.status(409).json({ error: "Sign in again to continue." });
    }
    res.clearCookie(googleCookie, challengeOptions);
    return res.json({ csrfToken: (await setSession(res, existing.id)).csrfToken });
  }
  if (password) return res.status(409).json({ error: "Account no longer available." });
  if (inviteToken && !email.endsWith("@gmail.com") && !claims.hd)
    return res.status(403).json({ error: "Use email and password for this team invitation." });
  res.clearCookie(googleCookie, challengeOptions);
  return registerAccount(res, {
    name: (claims.name?.trim() || email.split("@")[0]).slice(0, 100),
    email, inviteToken, googleSub: sub,
  });
});

app.post("/api/auth/register", authThrottle, async (req, res, next) => {
  try {
    const input = z
      .object({
        name: z.string().trim().min(1).max(100),
        email: z.string().trim().email().max(254),
        password: z.string().min(6, "Use at least 6 characters.").max(200),
        inviteToken: inviteField,
      })
      .strict()
      .parse(req.body);
    return await registerAccount(res, input);
  } catch (error) {
    return next(error);
  }
});

async function registerAccount(
  res: Response,
  input: { name: string; email: string; inviteToken?: string } & (
    { password: string; googleSub?: never } | { googleSub: string; password?: never }
  ),
) {
  const email = input.email.toLowerCase();
  const makeHash = () => input.password !== undefined ? bcrypt.hash(input.password, 12) : "!google";

  // Multi-user platform: any new email may create its OWN independent
  // workspace. The first account is no longer a special private-owner setup,
  // and no other account inherits the personal plan (see server/personalPlan.ts).
  if (!input.inviteToken) {
    if (
      await db.prepare("SELECT id FROM users WHERE lower(email)=?").get(email)
    )
      return res
        .status(409)
        .json({ error: "This email already has an account. Please sign in." });
    const passwordHash = await makeHash();
    // Recheck after the asynchronous hash: registration must stay idempotent.
    if (
      await db.prepare("SELECT id FROM users WHERE lower(email)=?").get(email)
    )
      return res
        .status(409)
        .json({ error: "This email already has an account. Please sign in." });
    const userId = id();
    await createWorkspace(userId, email, passwordHash, input.name, input.googleSub);
    return res.json({ csrfToken: (await setSession(res, userId)).csrfToken });
  }

  // Invitation flow is preserved exactly: team accounts get a profile and
  // team access only, never an owner's personal workspace.
  const lookup = async () =>
    (await db
      .prepare(
        "SELECT id,workspace_id,role,email FROM team_invites WHERE token_hash=? AND expires_at>? AND accepted_at IS NULL",
      )
      .get(hashInvite(input.inviteToken!), Date.now())) as
      | {
          id: string;
          workspace_id: string;
          role: "manager" | "member";
          email: string;
        }
      | undefined;
  const beforeHash = await lookup();
  if (!beforeHash || beforeHash.email.toLowerCase() !== email)
    return res.status(403).json({
      error:
        "This invitation is invalid, expired, or addressed to another email.",
    });
  const passwordHash = await makeHash();
  const userId = id(),
    stamp = now();
  await db.exec("BEGIN IMMEDIATE");
  try {
    const invite = await lookup();
    if (!invite || invite.email.toLowerCase() !== email) {
      await db.exec("ROLLBACK");
      return res.status(403).json({
        error: "This invitation is invalid, expired, or already used.",
      });
    }
    if (await db.prepare("SELECT id FROM users WHERE lower(email)=?").get(email)) {
      await db.exec("ROLLBACK");
      return res.status(409).json({
        error: "This email already has an account. Please sign in.",
      });
    }
    await db
      .prepare(
        "INSERT INTO users(id,email,password_hash,account_type,created_at,google_sub) VALUES (?,?,?,'team',?,?)",
      )
      .run(userId, email, passwordHash, stamp, input.googleSub ?? null);
    await db
      .prepare(
        "INSERT INTO settings(id,user_id,name,theme,auto_plan,daily_templates,created_at,updated_at) VALUES (?,?,?,'light',0,'[]',?,?)",
      )
      .run(id(), userId, input.name, stamp, stamp);
    await db
      .prepare(
        "INSERT INTO team_members(id,workspace_id,user_id,role,status,joined_at) VALUES (?,?,?,?,'active',?)",
      )
      .run(id(), invite.workspace_id, userId, invite.role, stamp);
    await db
      .prepare(
        "UPDATE team_invites SET accepted_at=? WHERE id=? AND accepted_at IS NULL",
      )
      .run(stamp, invite.id);
    await db
      .prepare(
        "INSERT INTO team_activity(id,workspace_id,actor_user_id,action,entity_type,entity_id,summary,created_at) VALUES (?,?,?,'joined','member',?,?,?)",
      )
      .run(
        id(),
        invite.workspace_id,
        userId,
        userId,
        `${input.name} joined the team`,
        stamp,
      );
    await db.exec("COMMIT");
  } catch (error) {
    await db.exec("ROLLBACK");
    throw error;
  }
  return res.json({ csrfToken: (await setSession(res, userId)).csrfToken });
}
app.post("/api/auth/login", authThrottle, async (req, res, next) => {
  try {
    const input = z
      .object({
        email: z.string().trim().email().max(254),
        password: z.string().max(200),
      })
      .strict()
      .parse(req.body);
    const user = await db
      .prepare("SELECT id,password_hash,account_type FROM users WHERE email=?")
      .get(input.email.toLowerCase()) as
      | { id: string; password_hash: string; account_type: "owner" | "team" }
      | undefined;
    // Verify against a fixed hash for unknown accounts to avoid a cheap account-existence timing oracle.
    const matches = await bcrypt.compare(
      input.password,
      user?.password_hash ||
        "$2b$12$C6UzMDM.H6dfI/f/IKcEe.ouQvB9ynvFq4EejZ4y4xO6K3mQZsVTa",
    );
    if (!user || !matches || !(await hasAccess(user)))
      return res.status(401).json({
        error: "Email or password is incorrect, or access is unavailable.",
      });
    res.json({ csrfToken: (await setSession(res, user.id)).csrfToken });
  } catch (error) {
    next(error);
  }
});
app.post("/api/auth/preview", authThrottle, async (_req, res) => {
  if (!preview) return res.status(404).json({ error: "Not found." });
  const user = await db
    .prepare("SELECT id FROM users WHERE email=?")
    .get("preview@momentum.local") as { id: string };
  const session = await setSession(res, user.id);
  return res.json({
    csrfToken: session.csrfToken,
    previewToken: session.token,
  });
});
app.post("/api/auth/logout", requireUser, async (req, res) => {
  await clearSession(req, res);
  res.json({ ok: true });
});

// Explicit, irreversible account deletion. Requires the account password and
// a typed confirmation, and refuses to orphan other active team members.
// Deletes only this account's own records in FK-safe order; no bulk reset.
app.delete("/api/account", requireUser, async (req, res, next) => {
  try {
    const input = z
      .object({
        password: z.string().min(1).max(200).optional(),
        credential: z.string().max(8192).optional(),
        confirm: z.literal("DELETE MY ACCOUNT"),
      })
      .strict()
      .parse(req.body);
    const userId = (res.locals.session as UserSession).user_id;
    const user = (await db
      .prepare("SELECT id,password_hash,google_sub FROM users WHERE id=?")
      .get(userId)) as { id: string; password_hash: string; google_sub: string | null } | undefined;
    if (!user) return res.status(404).json({ error: "Account not found." });
    if (user.password_hash === "!google") {
      const verified = input.credential && await verifyGoogle(req, input.credential);
      if (!verified || verified.sub !== user.google_sub)
        return res.status(401).json({ error: "Confirm with the same Google account." });
      res.clearCookie(googleCookie, challengeOptions);
    } else if (!input.password || !(await bcrypt.compare(input.password, user.password_hash)))
      return res.status(401).json({ error: "Password does not match." });

    const others = (await db
      .prepare(
        `SELECT COUNT(*) AS count FROM team_members m
         JOIN team_workspaces w ON w.id=m.workspace_id
         WHERE w.owner_user_id=? AND m.user_id!=? AND m.status='active'`,
      )
      .get(userId, userId)) as { count: number } | undefined;
    if (Number(others?.count ?? 0) > 0)
      return res.status(409).json({
        error:
          "Remove all other active team members before deleting your account, so their shared workspace is not orphaned.",
      });

    await db.exec("BEGIN IMMEDIATE");
    try {
      // Children before parents; personal rows cascade from users.
      await db.prepare("DELETE FROM team_activity WHERE actor_user_id=?").run(userId);
      await db.prepare("DELETE FROM team_comments WHERE user_id=?").run(userId);
      await db
        .prepare(
          "DELETE FROM team_tasks WHERE assignee_user_id=? OR created_by=? OR reviewer_user_id=?",
        )
        .run(userId, userId, userId);
      await db
        .prepare("DELETE FROM team_goals WHERE created_by=?")
        .run(userId);
      await db.prepare("DELETE FROM team_invites WHERE invited_by=?").run(userId);
      await db.prepare("DELETE FROM team_members WHERE user_id=?").run(userId);
      await db
        .prepare("DELETE FROM team_workspaces WHERE owner_user_id=?")
        .run(userId);
      await db.prepare("DELETE FROM users WHERE id=?").run(userId);
      await db.exec("COMMIT");
    } catch (error) {
      await db.exec("ROLLBACK");
      throw error;
    }
    res.clearCookie(sessionCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    });
    return res.json({ ok: true, deleted: true });
  } catch (error) {
    return next(error);
  }
});

// Team routes share authentication and CSRF protection, but never expose
// owner-only personal resources to team accounts.
app.use("/api/team", requireUser, teamRouter);
app.use("/api", requireUser, async (_req, res, next) => {
  if ((res.locals.session as UserSession).account_type !== "owner")
    return res
      .status(403)
      .json({ error: "This account can access shared team work only." });
  return next();
});

const resources = Object.keys(configs) as Resource[];
async function tableRows(resource: Resource, userId: string) {
  return await db
    .prepare(
      `SELECT * FROM ${resource} WHERE user_id=? ORDER BY created_at DESC`,
    )
    .all(userId);
}
async function getBootstrap(userId: string) {
  const settings = await db
    .prepare("SELECT * FROM settings WHERE user_id=?")
    .get(userId);
  const result: Record<string, unknown> = { settings };
  for (const resource of resources)
    result[resource] = await tableRows(resource, userId);
  return result;
}
app.get("/api/bootstrap", requireUser, async (_req, res) => {
  const userId = (res.locals.session as UserSession).user_id;
  await ensureDailyPlan(userId);
  res.json(await getBootstrap(userId));
});
app.get("/api/export", requireUser, async (_req, res) => {
  const userId = (res.locals.session as UserSession).user_id;
  const workspaceId = await ensureTeamOwnerWorkspace(userId);
  // The JSON export contains shared work but never password hashes, session
  // secrets, or invitation token hashes. Full recovery still requires a DB backup.
  const team = {
    workspace: await db
      .prepare(
        "SELECT id,name,created_at,updated_at FROM team_workspaces WHERE id=?",
      )
      .get(workspaceId),
    members: await db
      .prepare(
        "SELECT m.user_id,m.role,m.status,m.joined_at,u.email,s.name FROM team_members m JOIN users u ON u.id=m.user_id JOIN settings s ON s.user_id=m.user_id WHERE m.workspace_id=?",
      )
      .all(workspaceId),
    goals: await db
      .prepare("SELECT * FROM team_goals WHERE workspace_id=?")
      .all(workspaceId),
    tasks: await db
      .prepare("SELECT * FROM team_tasks WHERE workspace_id=?")
      .all(workspaceId),
    comments: await db
      .prepare(
        "SELECT c.* FROM team_comments c JOIN team_tasks t ON t.id=c.task_id WHERE t.workspace_id=?",
      )
      .all(workspaceId),
    activity: await db
      .prepare("SELECT * FROM team_activity WHERE workspace_id=?")
      .all(workspaceId),
    invitations: await db
      .prepare(
        "SELECT id,email,role,expires_at,accepted_at,created_at FROM team_invites WHERE workspace_id=?",
      )
      .all(workspaceId),
  };
  res.json({
    format: "momentum-os-export",
    version: 1,
    exported_at: now(),
    data: await getBootstrap(userId),
    team,
  });
});
app.patch("/api/settings", requireUser, async (req, res, next) => {
  try {
    const userId = (res.locals.session as UserSession).user_id;
    const data = settingsSchema.parse(req.body) as Record<
      string,
      string | number
    >;
    const existing = await db
      .prepare("SELECT * FROM settings WHERE user_id=?")
      .get(userId) as Record<string, string | number>;
    if (
      String(data.work_start ?? existing.work_start) >=
      String(data.work_end ?? existing.work_end)
    )
      return res
        .status(400)
        .json({ error: "Workday end must be after its start." });
    const keys = Object.keys(data);
    if (keys.length)
      await db.prepare(
        `UPDATE settings SET ${keys.map((key) => `${key}=?`).join(",")},updated_at=? WHERE user_id=?`,
      ).run(...keys.map((key) => data[key]), now(), userId);
    return res.json(
      await db.prepare("SELECT * FROM settings WHERE user_id=?").get(userId),
    );
  } catch (error) {
    return next(error);
  }
});

const rolloverSchema = z
  .object({
    source_cycle_id: z.string().uuid(),
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    theme: z.string().trim().max(240),
    objective: z.string().trim().max(20000),
    objectives: z.string().trim().max(20000),
    sales_target: z.number().int().min(0).max(1_000_000_000),
    revenue_target: z.number().min(0).max(1_000_000_000),
    outreach_target: z.number().int().min(0).max(1_000_000_000),
    projects_target: z.number().int().min(0).max(1_000_000_000),
    chapter_content_target: z.number().int().min(0).max(1_000_000_000),
    course_days: z.string().regex(/^(?:[0-6](?:,[0-6])*)?$/),
    session_day: z.number().int().min(0).max(6),
    carry_tasks: z.boolean(),
  })
  .strict();
app.post("/api/cycles/rollover", requireUser, async (req, res, next) => {
  try {
    const data = rolloverSchema.parse(req.body);
    const userId = (res.locals.session as UserSession).user_id;
    const source = await db
      .prepare("SELECT id FROM cycles WHERE id=? AND user_id=?")
      .get(data.source_cycle_id, userId);
    if (!source)
      return res.status(404).json({ error: "Source cycle not found." });
    if (
      await db
        .prepare("SELECT id FROM cycles WHERE user_id=? AND month=?")
        .get(userId, data.month)
    )
      return res.status(409).json({
        error:
          "A cycle for that month already exists. Select it from the cycle menu.",
      });
    const newId = id();
    const stamp = now();
    await db.exec("BEGIN IMMEDIATE");
    try {
      await db.prepare(
        "UPDATE cycles SET status='archived',updated_at=? WHERE user_id=? AND status='active'",
      ).run(stamp, userId);
      await db.prepare(
        `INSERT INTO cycles(id,user_id,month,theme,objective,objectives,sales_target,revenue_target,outreach_target,projects_target,chapter_content_target,course_days,session_day,status,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'active',?,?)`,
      ).run(
        newId,
        userId,
        data.month,
        data.theme,
        data.objective,
        data.objectives,
        data.sales_target,
        data.revenue_target,
        data.outreach_target,
        data.projects_target,
        data.chapter_content_target,
        data.course_days,
        data.session_day,
        stamp,
        stamp,
      );
      if (data.carry_tasks) {
        const tasks = await db
          .prepare(
            "SELECT * FROM tasks WHERE user_id=? AND cycle_id=? AND status IN ('todo','in_progress','deferred')",
          )
          .all(userId, data.source_cycle_id) as Array<
          Record<string, string | number | null>
        >;
        const insert =
          db.prepare(`INSERT INTO tasks(id,user_id,work_id,cycle_id,project_id,session_id,carried_from_id,title,description,category,priority,status,due_date,scheduled_time,estimated_minutes,actual_minutes,sort_order,notes,created_at,updated_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,'todo',?,?,?,?,?,?,?,?)`);
        for (const task of tasks) {
          const first = `${data.month}-01`;
          const due =
            task.due_date && String(task.due_date) >= first
              ? String(task.due_date)
              : first;
          await insert.run(
            id(),
            userId,
            task.work_id,
            newId,
            task.project_id,
            task.session_id,
            task.id,
            task.title,
            task.description,
            task.category,
            task.priority,
            due,
            task.scheduled_time,
            task.estimated_minutes,
            task.actual_minutes,
            task.sort_order,
            task.notes,
            stamp,
            stamp,
          );
          await db.prepare(
            "UPDATE tasks SET status='carried',updated_at=? WHERE id=? AND user_id=?",
          ).run(stamp, task.id, userId);
        }
      }
      await db.exec("COMMIT");
    } catch (error) {
      await db.exec("ROLLBACK");
      throw error;
    }
    return res
      .status(201)
      .json(
        await db
          .prepare("SELECT * FROM cycles WHERE id=? AND user_id=?")
          .get(newId, userId),
      );
  } catch (error) {
    return next(error);
  }
});

function resourceFor(value: string): Resource | undefined {
  return resources.find((resource) => resource === value);
}
async function validateReferences(data: Record<string, unknown>, userId: string) {
  for (const [key, table] of Object.entries(foreignKeys)) {
    if (typeof data[key] === "string" && data[key]) {
      const row = await db
        .prepare(`SELECT id FROM ${table} WHERE id=? AND user_id=?`)
        .get(data[key] as string, userId);
      if (!row) throw new Error(`INVALID_REFERENCE:${key}`);
    }
  }
}
function normalize(data: Record<string, unknown>) {
  for (const key of Object.keys(data)) {
    if (
      data[key] === "" &&
      (key.endsWith("_id") ||
        key.endsWith("_date") ||
        ["day", "week_start", "researched_at"].includes(key))
    )
      data[key] = null;
  }
  return data;
}
async function validateBusinessRules(
  resource: Resource,
  data: Record<string, unknown>,
  existing: Record<string, unknown> | undefined,
  userId: string,
) {
  if (
    resource === "content_items" &&
    existing &&
    [
      "title",
      "body",
      "ai_assisted",
      "session_id",
      "project_id",
      "asset_url",
    ].some((key) => key in data && data[key] !== existing[key]) &&
    !("human_approved" in data)
  )
    data.human_approved = 0;
  const combined = { ...(existing || {}), ...data };
  if (
    resource === "sales" &&
    combined.status === "paid" &&
    Number(combined.amount) <= 0
  )
    throw new Error(
      "VALIDATION:A confirmed paid sale must have an amount greater than zero.",
    );
  if (resource === "sales" && combined.cycle_id && combined.sale_date) {
    const selected = await db
      .prepare("SELECT month FROM cycles WHERE id=? AND user_id=?")
      .get(String(combined.cycle_id), userId) as { month: string } | undefined;
    if (selected && !String(combined.sale_date).startsWith(selected.month))
      throw new Error(
        "VALIDATION:Sale date must fall within its operating cycle.",
      );
  }
  if (
    resource === "content_items" &&
    ["Published", "Distributed"].includes(String(combined.status)) &&
    (combined.ai_assisted === 1 || combined.session_id) &&
    combined.human_approved !== 1
  ) {
    throw new Error(
      "VALIDATION:Human review and approval are required before marking this content published.",
    );
  }
  const profile = await db
    .prepare("SELECT timezone FROM settings WHERE user_id=?")
    .get(userId) as { timezone: string };
  if (resource === "tasks" && "status" in data) {
    if (data.status === "done" && existing?.status !== "done")
      data.completed_at = now();
    if (data.status !== "done" && existing?.status === "done")
      data.completed_at = null;
  }
  if (resource === "projects" && "stage" in data) {
    if (data.stage === "Completed" && existing?.stage !== "Completed")
      data.completed_at = now();
    if (data.stage !== "Completed" && existing?.stage === "Completed")
      data.completed_at = null;
  }
  if (
    resource === "content_items" &&
    ["Published", "Distributed"].includes(String(combined.status)) &&
    !combined.published_date
  )
    data.published_date = dateInZone(profile.timezone);
}
async function makeSessionPlan(
  userId: string,
  sessionId: string,
  data: Record<string, unknown>,
) {
  const stamp = now();
  const checklist = [
    "Choose the topic and central question",
    "Confirm the guest",
    "Prepare the promotional assets",
    "Share the announcement and reminders",
    "Collect audience questions",
    "Prepare the live session",
    "Save the recording and transcript",
    "Review and approve the article or summary",
    "Share the replay and lessons",
  ];
  const insert = db.prepare(
    "INSERT INTO session_checklists(id,user_id,session_id,title,done,sort_order,created_at,updated_at) VALUES (?,?,?,?,0,?,?,?)",
  );
  for (const [index, title] of checklist.entries())
    await insert.run(id(), userId, sessionId, title, index, stamp, stamp);
  const insertTask = db.prepare(
    `INSERT INTO tasks(id,user_id,work_id,cycle_id,session_id,title,category,priority,status,due_date,estimated_minutes,sort_order,created_at,updated_at) VALUES (?,?,?,?,?,?,'Next Chapter','medium','todo',?,0,?,?,?)`,
  );
  const sessionTasks = [
    "Prepare promotion",
    "Plan the session",
    "Review the post-session editorial",
  ];
  for (const [index, title] of sessionTasks.entries()) {
    await insertTask.run(
      id(),
      userId,
      (data.work_id as string | null) || null,
      (data.cycle_id as string | null) || null,
      sessionId,
      `${title}: ${String(data.title)}`,
      data.session_date as string,
      100 + index,
      stamp,
      stamp,
    );
  }
}

app.post("/api/:resource", requireUser, async (req, res, next) => {
  try {
    const resource = resourceFor(req.params.resource);
    if (!resource || resource === "cycles")
      return res.status(404).json({ error: "Resource not found." });
    const userId = (res.locals.session as UserSession).user_id;
    const config = configs[resource];
    const data = normalize(
      config.schema.parse(req.body) as Record<string, unknown>,
    );
    for (const key of config.required)
      if (data[key] === undefined || data[key] === null || data[key] === "")
        return res
          .status(400)
          .json({ error: `${key.replaceAll("_", " ")} is required.` });
    await validateReferences(data, userId);
    await validateBusinessRules(resource, data, undefined, userId);
    const newId = id();
    const stamp = now();
    const fields = [
      "id",
      "user_id",
      ...Object.keys(data),
      "created_at",
      "updated_at",
    ];
    const values = [
      newId,
      userId,
      ...Object.values(data),
      stamp,
      stamp,
    ] as Array<string | number | null>;
    await db.exec("BEGIN IMMEDIATE");
    try {
      await db.prepare(
        `INSERT INTO ${resource}(${fields.join(",")}) VALUES (${fields.map(() => "?").join(",")})`,
      ).run(...values);
      if (resource === "chapter_sessions") await makeSessionPlan(userId, newId, data);
      await db.exec("COMMIT");
    } catch (error) {
      await db.exec("ROLLBACK");
      throw error;
    }
    return res
      .status(201)
      .json(
        await db
          .prepare(`SELECT * FROM ${resource} WHERE id=? AND user_id=?`)
          .get(newId, userId),
      );
  } catch (error) {
    return next(error);
  }
});
app.patch("/api/:resource/:id", requireUser, async (req, res, next) => {
  try {
    const resource = resourceFor(req.params.resource);
    if (!resource)
      return res.status(404).json({ error: "Resource not found." });
    const userId = (res.locals.session as UserSession).user_id;
    const existing = await db
      .prepare(`SELECT * FROM ${resource} WHERE id=? AND user_id=?`)
      .get(req.params.id, userId) as Record<string, unknown> | undefined;
    if (!existing) return res.status(404).json({ error: "Record not found." });
    const data = normalize(
      configs[resource].schema.parse(req.body) as Record<string, unknown>,
    );
    if (resource === "cycles" && ("month" in data || "status" in data))
      return res.status(400).json({
        error:
          "Create a new cycle instead of changing an existing month or its archival status.",
      });
    for (const key of configs[resource].required)
      if (key in data && (data[key] === null || data[key] === ""))
        return res
          .status(400)
          .json({ error: `${key.replaceAll("_", " ")} is required.` });
    await validateReferences(data, userId);
    await validateBusinessRules(resource, data, existing, userId);
    const keys = Object.keys(data);
    if (keys.length)
      await db.prepare(
        `UPDATE ${resource} SET ${keys.map((key) => `${key}=?`).join(",")},updated_at=? WHERE id=? AND user_id=?`,
      ).run(
        ...keys.map((key) => data[key] as string | number | null),
        now(),
        req.params.id,
        userId,
      );
    return res.json(
      await db
        .prepare(`SELECT * FROM ${resource} WHERE id=? AND user_id=?`)
        .get(req.params.id, userId),
    );
  } catch (error) {
    return next(error);
  }
});
app.delete("/api/:resource/:id", requireUser, async (req, res, next) => {
  try {
    const resource = resourceFor(req.params.resource);
    if (!resource)
      return res.status(404).json({ error: "Resource not found." });
    if (["cycles", "products"].includes(resource))
      return res
        .status(400)
        .json({ error: "Archive this record instead to preserve history." });
    const result = await db
      .prepare(`DELETE FROM ${resource} WHERE id=? AND user_id=?`)
      .run(req.params.id, (res.locals.session as UserSession).user_id);
    if (!Number(result.changes))
      return res.status(404).json({ error: "Record not found." });
    return res.json({ ok: true });
  } catch (error) {
    return next(error);
  }
});

app.use("/api", (_req, res) => res.status(404).json({ error: "Not found." }));
if (process.env.NODE_ENV === "production") {
  const dist = resolve(process.cwd(), "dist");
  if (existsSync(dist)) {
    app.use(express.static(dist, { index: false }));
    app.get("*", (_req, res) => res.sendFile(resolve(dist, "index.html")));
  }
}
app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof ZodError)
    return res
      .status(400)
      .json({ error: error.issues[0]?.message || "Please check the form." });
  const message = error instanceof Error ? error.message : "";
  if (message.startsWith("VALIDATION:"))
    return res.status(400).json({ error: message.slice(11) });
  if (message.startsWith("INVALID_REFERENCE:"))
    return res.status(400).json({
      error: `The selected ${message.slice(18).replace("_id", "").replaceAll("_", " ")} is unavailable.`,
    });
  if (message.includes("UNIQUE constraint failed"))
    return res
      .status(409)
      .json({ error: "A record for this date or month already exists." });
  console.error("Request failed:", error);
  return res
    .status(500)
    .json({ error: "Something went wrong. Your data was not saved." });
});

// Export the app so a Netlify Function can wrap it. Importing must NOT call
// app.listen(); direct execution (npm start / dev / tests) still listens.
export { app };

if (process.env.MOMENTUM_IMPORT_ONLY !== "1") {
  // Async IIFE, not top-level await: preview setup must finish before the
  // server starts listening, while the module stays valid in a CJS bundle.
  void (async () => {
    try {
      await ensurePreviewWorkspace();
      app.listen(port, "0.0.0.0", () =>
        console.log(
          `Momentum OS API listening on ${port}${preview ? " (isolated preview mode)" : ""}`,
        ),
      );
    } catch (error) {
      console.error("Momentum OS API failed to start:", error);
      process.exitCode = 1;
    }
  })();
}
