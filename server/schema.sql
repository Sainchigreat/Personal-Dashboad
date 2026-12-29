PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS app_migrations (
  name TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  google_sub TEXT,
  account_type TEXT NOT NULL DEFAULT 'owner' CHECK(account_type IN ('owner','team')),
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf_token TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Chisom Ogbonna',
  business_name TEXT NOT NULL DEFAULT '',
  timezone TEXT NOT NULL DEFAULT 'Africa/Lagos',
  work_start TEXT NOT NULL DEFAULT '08:00',
  work_end TEXT NOT NULL DEFAULT '17:00',
  theme TEXT NOT NULL DEFAULT 'light',
  platforms TEXT NOT NULL DEFAULT 'Instagram,LinkedIn,YouTube,WhatsApp',
  notifications_enabled INTEGER NOT NULL DEFAULT 1,
  auto_plan INTEGER NOT NULL DEFAULT 1,
  daily_templates TEXT NOT NULL DEFAULT '[]',
  onboarding_completed INTEGER NOT NULL DEFAULT 0,
  onboarding_profile TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS cycles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  theme TEXT NOT NULL DEFAULT '',
  objective TEXT NOT NULL DEFAULT '',
  objectives TEXT NOT NULL DEFAULT '',
  sales_target INTEGER NOT NULL DEFAULT 0,
  revenue_target REAL NOT NULL DEFAULT 0,
  outreach_target INTEGER NOT NULL DEFAULT 0,
  projects_target INTEGER NOT NULL DEFAULT 0,
  chapter_content_target INTEGER NOT NULL DEFAULT 0,
  course_days TEXT NOT NULL DEFAULT '2,3,5',
  session_day INTEGER NOT NULL DEFAULT 5,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(user_id, month)
);
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price REAL NOT NULL DEFAULT 0,
  description TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS work_spaces (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  kind TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cycle_id TEXT REFERENCES cycles(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'Campaign',
  brief TEXT NOT NULL DEFAULT '',
  objective TEXT NOT NULL DEFAULT '',
  deliverables TEXT NOT NULL DEFAULT '',
  stage TEXT NOT NULL DEFAULT 'Brief',
  priority TEXT NOT NULL DEFAULT 'medium',
  start_date TEXT,
  deadline TEXT,
  reference_url TEXT NOT NULL DEFAULT '',
  final_url TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  completed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS chapter_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cycle_id TEXT REFERENCES cycles(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  central_question TEXT NOT NULL DEFAULT '',
  guest TEXT NOT NULL DEFAULT '',
  session_date TEXT NOT NULL,
  session_time TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Planning',
  youtube_url TEXT NOT NULL DEFAULT '',
  recording_url TEXT NOT NULL DEFAULT '',
  transcript TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cycle_id TEXT REFERENCES cycles(id) ON DELETE SET NULL,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  session_id TEXT REFERENCES chapter_sessions(id) ON DELETE SET NULL,
  carried_from_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Personal',
  priority TEXT NOT NULL DEFAULT 'medium',
  status TEXT NOT NULL DEFAULT 'todo',
  due_date TEXT,
  scheduled_time TEXT NOT NULL DEFAULT '',
  estimated_minutes INTEGER NOT NULL DEFAULT 0,
  actual_minutes INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  completed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS generated_days (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  PRIMARY KEY(user_id, day)
);
CREATE TABLE IF NOT EXISTS sales (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cycle_id TEXT REFERENCES cycles(id) ON DELETE SET NULL,
  product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
  buyer TEXT NOT NULL DEFAULT '',
  amount REAL NOT NULL DEFAULT 0,
  sale_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  source TEXT NOT NULL DEFAULT 'Other',
  reference TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cycle_id TEXT REFERENCES cycles(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  contact TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'Other',
  status TEXT NOT NULL DEFAULT 'New',
  enquiry_date TEXT,
  follow_up_date TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cycle_id TEXT REFERENCES cycles(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'WhatsApp',
  status TEXT NOT NULL DEFAULT 'Planned',
  start_date TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS promotions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cycle_id TEXT REFERENCES cycles(id) ON DELETE SET NULL,
  promotion_date TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'WhatsApp',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS prospects (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company TEXT NOT NULL,
  contact TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  industry TEXT NOT NULL DEFAULT '',
  business_type TEXT NOT NULL DEFAULT '',
  opportunity TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Researching',
  researched_at TEXT,
  follow_up_date TEXT,
  deal_value REAL NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS interactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  prospect_id TEXT NOT NULL REFERENCES prospects(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'outreach',
  channel TEXT NOT NULL DEFAULT 'Email',
  occurred_date TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company TEXT NOT NULL,
  role TEXT NOT NULL,
  url TEXT NOT NULL DEFAULT '',
  applied_date TEXT,
  follow_up_date TEXT,
  status TEXT NOT NULL DEFAULT 'Interested',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS content_items (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cycle_id TEXT REFERENCES cycles(id) ON DELETE SET NULL,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  session_id TEXT REFERENCES chapter_sessions(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  pillar TEXT NOT NULL DEFAULT 'Creative direction',
  platform TEXT NOT NULL DEFAULT 'Instagram',
  format TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Idea',
  planned_date TEXT,
  published_date TEXT,
  body TEXT NOT NULL DEFAULT '',
  asset_url TEXT NOT NULL DEFAULT '',
  ai_assisted INTEGER NOT NULL DEFAULT 0,
  human_approved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS session_checklists (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL REFERENCES chapter_sessions(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS daily_notes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  wins TEXT NOT NULL DEFAULT '',
  blockers TEXT NOT NULL DEFAULT '',
  lessons TEXT NOT NULL DEFAULT '',
  tomorrow TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(user_id, day)
);
CREATE TABLE IF NOT EXISTS weekly_reviews (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week_start TEXT NOT NULL,
  wins TEXT NOT NULL DEFAULT '',
  blockers TEXT NOT NULL DEFAULT '',
  lessons TEXT NOT NULL DEFAULT '',
  priorities TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(user_id, week_start)
);
CREATE INDEX IF NOT EXISTS idx_tasks_user_due ON tasks(user_id, due_date);
CREATE INDEX IF NOT EXISTS idx_sales_user_cycle ON sales(user_id, cycle_id, status);
CREATE INDEX IF NOT EXISTS idx_interactions_user_date ON interactions(user_id, occurred_date);
CREATE INDEX IF NOT EXISTS idx_content_user_date ON content_items(user_id, planned_date);
CREATE INDEX IF NOT EXISTS idx_sessions_user_date ON chapter_sessions(user_id, session_date);

-- Shared Team Workspace is deliberately separate from owner-only personal records.
CREATE TABLE IF NOT EXISTS team_workspaces (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Team Workspace',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS team_members (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES team_workspaces(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('owner','manager','member')),
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended')),
  joined_at TEXT NOT NULL,
  UNIQUE(workspace_id,user_id)
);
CREATE TABLE IF NOT EXISTS team_invites (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES team_workspaces(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('manager','member')),
  token_hash TEXT NOT NULL UNIQUE,
  invited_by TEXT NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL,
  accepted_at TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS team_goals (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES team_workspaces(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  target REAL NOT NULL DEFAULT 1,
  current REAL NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'deliverables',
  due_date TEXT,
  owner_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS team_tasks (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES team_workspaces(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  assignee_user_id TEXT NOT NULL REFERENCES users(id),
  goal_id TEXT REFERENCES team_goals(id) ON DELETE SET NULL,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK(priority IN ('low','medium','high')),
  status TEXT NOT NULL DEFAULT 'assigned' CHECK(status IN ('assigned','in_progress','submitted','revision_requested','approved','completed')),
  due_date TEXT,
  deliverable TEXT NOT NULL DEFAULT '',
  submission TEXT NOT NULL DEFAULT '',
  reviewer_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  feedback TEXT NOT NULL DEFAULT '',
  submitted_at TEXT,
  reviewed_at TEXT,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS team_comments (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES team_tasks(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS team_activity (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES team_workspaces(id) ON DELETE CASCADE,
  actor_user_id TEXT NOT NULL REFERENCES users(id),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_team_tasks_workspace_due ON team_tasks(workspace_id,due_date);
CREATE INDEX IF NOT EXISTS idx_team_tasks_assignee ON team_tasks(assignee_user_id,status);
CREATE INDEX IF NOT EXISTS idx_team_activity_workspace ON team_activity(workspace_id,created_at);
CREATE INDEX IF NOT EXISTS idx_team_invites_email ON team_invites(email,expires_at);

-- ---------------------------------------------------------------------------
-- Goal hierarchy (additive, 2026-11-02). Never modify or remove existing rows.
-- Monthly -> Weekly -> Daily: weekly_goals link to monthly_goals (one primary
-- parent via monthly_goal_id, additional parents via goal_links), and tasks
-- link to a weekly goal via tasks.weekly_goal_id (added by the additive
-- migration in server/db.ts / the versioned PostgreSQL migration).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS monthly_goals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL DEFAULT 'personal',
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  metric_type TEXT NOT NULL DEFAULT 'outcome',
  source TEXT NOT NULL DEFAULT 'manual',
  target REAL NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT '',
  baseline REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  start_date TEXT,
  end_date TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS weekly_goals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL DEFAULT 'personal',
  monthly_goal_id TEXT REFERENCES monthly_goals(id) ON DELETE SET NULL,
  cycle_id TEXT REFERENCES cycles(id) ON DELETE SET NULL,
  week_start TEXT NOT NULL,
  week_end TEXT NOT NULL,
  outcome TEXT NOT NULL,
  target REAL NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT '',
  current REAL NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'manual',
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  assignee_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  priority TEXT NOT NULL DEFAULT 'medium',
  status TEXT NOT NULL DEFAULT 'active',
  visibility TEXT NOT NULL DEFAULT 'private',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS goal_links (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  weekly_goal_id TEXT NOT NULL REFERENCES weekly_goals(id) ON DELETE CASCADE,
  monthly_goal_id TEXT NOT NULL REFERENCES monthly_goals(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (weekly_goal_id, monthly_goal_id)
);
CREATE INDEX IF NOT EXISTS idx_goal_links_user ON goal_links(user_id);
CREATE INDEX IF NOT EXISTS idx_monthly_goals_user_status ON monthly_goals(user_id,status);
CREATE INDEX IF NOT EXISTS idx_monthly_goals_workspace ON monthly_goals(workspace_id,user_id);
CREATE INDEX IF NOT EXISTS idx_monthly_goals_dates ON monthly_goals(start_date,end_date);
CREATE INDEX IF NOT EXISTS idx_weekly_goals_parent ON weekly_goals(monthly_goal_id,status);
CREATE INDEX IF NOT EXISTS idx_weekly_goals_week ON weekly_goals(user_id,week_start,week_end);
CREATE INDEX IF NOT EXISTS idx_weekly_goals_assignee ON weekly_goals(assignee_id,status);
CREATE INDEX IF NOT EXISTS idx_goal_links_monthly ON goal_links(monthly_goal_id);

-- ---------------------------------------------------------------------------
-- Next Chapter speaker / partner register (additive, 2026-11-02).
-- Deliberately separate from the Graphic Design with AI promotional-partner
-- workflow, which lives in the daily routine / Course Growth.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS speakers (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL DEFAULT 'personal',
  session_id TEXT REFERENCES chapter_sessions(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  organisation TEXT NOT NULL DEFAULT '',
  biography TEXT NOT NULL DEFAULT '',
  topic TEXT NOT NULL DEFAULT '',
  invitation_status TEXT NOT NULL DEFAULT 'not_invited',
  confirmation_status TEXT NOT NULL DEFAULT 'pending',
  agreed_date TEXT,
  alternative_dates TEXT NOT NULL DEFAULT '',
  reminder_dates TEXT NOT NULL DEFAULT '',
  reminder_status TEXT NOT NULL DEFAULT 'not_sent',
  asset_requirements TEXT NOT NULL DEFAULT '',
  asset_approval_status TEXT NOT NULL DEFAULT 'pending',
  bio_photo_received INTEGER NOT NULL DEFAULT 0,
  flyer_approved INTEGER NOT NULL DEFAULT 0,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS speaker_followups (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  speaker_id TEXT NOT NULL REFERENCES speakers(id) ON DELETE CASCADE,
  occurred_date TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_speakers_user_status ON speakers(user_id,invitation_status);
CREATE INDEX IF NOT EXISTS idx_speakers_session ON speakers(session_id);
CREATE INDEX IF NOT EXISTS idx_speakers_owner ON speakers(owner_id);
CREATE INDEX IF NOT EXISTS idx_speaker_followups_speaker ON speaker_followups(speaker_id,occurred_date);

-- Exactly one verified account may carry Chisom's personal November plan.
-- All other accounts start clean; this marker never seeds data, it only scopes
-- the personal planner in server/personalPlan.ts.
CREATE TABLE IF NOT EXISTS personal_plan_owner (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  marked_at TEXT NOT NULL
);
