import PasswordField from "../components/PasswordField";
import GoogleButton from "../components/GoogleButton";
import { optionalNav } from "../components/Shell";
import WeekdayPicker from "../components/WeekdayPicker";
import { preferences, enabledTools } from "../lib/workspace";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Archive,
  CircleDollarSign,
  Download,
  LockKeyhole,
  LogOut,
  Plus,
} from "lucide-react";
import { api } from "../lib/api";
import type { ThemePreference } from "../types";
import { asRecord, useApp } from "../lib/store";
import { displayMonth } from "../lib/date";
import { currency } from "../lib/metrics";
import {
  Button,
  PageHeader,
  Pill,
  SectionHeading,
  Tabs,
} from "../components/UI";

type DailyTemplate = {
  title: string;
  category?: string;
  priority?: string;
  estimated_minutes?: number;
};
function templatesFrom(value: string): DailyTemplate[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
export default function Settings() {
  const {
    data,
    cycle,
    selectCycle,
    openForm,
    updateSettings,
    toast,
    auth,
    signOut,
  } = useApp();
  const [deletionCredential, setDeletionCredential] = useState("");
  const [tab, setTab] = useState("general");
  const [saving, setSaving] = useState(false);
  const settings = data.settings;
  const [tools, setTools] = useState(() => enabledTools(data));
  const [days, setDays] = useState(() =>
    (preferences(data).workingDays ?? "1,2,3,4,5").split(",").filter(Boolean),
  );
  const [values, setValues] = useState({
    name: settings.name,
    business_name: settings.business_name,
    timezone: settings.timezone,
    work_start: settings.work_start,
    work_end: settings.work_end,
    theme: settings.theme,
    platforms: settings.platforms,
    notifications_enabled: Boolean(settings.notifications_enabled),
    auto_plan: Boolean(settings.auto_plan),
    templates: templatesFrom(settings.daily_templates)
      .map((item) => item.title)
      .join("\n"),
  });
  useEffect(() => {
    setValues({
      name: settings.name,
      business_name: settings.business_name,
      timezone: settings.timezone,
      work_start: settings.work_start,
      work_end: settings.work_end,
      theme: settings.theme,
      platforms: settings.platforms,
      notifications_enabled: Boolean(settings.notifications_enabled),
      auto_plan: Boolean(settings.auto_plan),
      templates: templatesFrom(settings.daily_templates)
        .map((item) => item.title)
        .join("\n"),
    });
  }, [settings.updated_at]);
  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const previous = templatesFrom(settings.daily_templates);
      const templates = values.templates
        .split("\n")
        .map((title) => title.trim())
        .filter(Boolean)
        .map(
          (title) =>
            previous.find((item) => item.title === title) || {
              title,
              category: "Personal",
              priority: "medium",
              estimated_minutes: 0,
            },
        );
      const platforms = values.platforms
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
        .join(",");
      await updateSettings({
        onboarding_completed: 1,
        onboarding_profile: JSON.stringify({
          ...preferences(data),
          tools,
          workingDays: days.join(","),
        }),
        name: values.name,
        business_name: values.business_name,
        timezone: values.timezone,
        work_start: values.work_start,
        work_end: values.work_end,
        theme: values.theme,
        platforms,
        notifications_enabled: values.notifications_enabled ? 1 : 0,
        auto_plan: values.auto_plan ? 1 : 0,
        daily_templates: JSON.stringify(templates),
      });
      toast("Preferences saved.");
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Unable to save preferences.",
        "error",
      );
    } finally {
      setSaving(false);
    }
  }
  async function exportData() {
    try {
      const output = await api<unknown>("/export");
      const blob = new Blob([JSON.stringify(output, null, 2)], {
        type: "application/json",
      });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `momentum-os-backup-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(link.href);
      toast("Your backup has been downloaded.");
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Unable to export your data.",
        "error",
      );
    }
  }
  async function logout() {
    try {
      await signOut();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Unable to sign out.", "error");
    }
  }
  const cycles = data.cycles
    .slice()
    .sort((a, b) => b.month.localeCompare(a.month));
  const previous = data.cycles
    .filter((item) => item.month < cycle.month)
    .sort((a, b) => b.month.localeCompare(a.month))[0];
  const totals = (cycleId: string) => {
    const sales = data.sales.filter(
      (sale) => sale.cycle_id === cycleId && sale.status === "paid",
    );
    return {
      sales: sales.length,
      revenue: sales.reduce((sum, item) => sum + item.amount, 0),
    };
  };
  const currentTotals = totals(cycle.id);
  const previousTotals = previous ? totals(previous.id) : null;
  return (
    <div className="page-wrap settings-page">
      <PageHeader title="Settings" />
      <div className="settings-tabs">
        <Tabs
          selected={tab}
          onChange={setTab}
          tabs={[
            { id: "general", label: "General" },
            ...(tools.includes("command") ||
            data.work_spaces?.some((p) => p.kind !== "blank")
              ? [{ id: "cycles", label: "Cycles" }]
              : []),
            {
              id: "products",
              label: tools.includes("course") ? "Products & data" : "Data",
            },
          ]}
        />
      </div>
      {tab === "general" && (
        <div className="settings-layout">
          <div className="settings-main">
            <form onSubmit={save}>
              <section className="panel settings-section">
                <SectionHeading title="Your workspace" />
                <div className="settings-form-grid">
                  <label>
                    Display name
                    <input
                      value={values.name}
                      onChange={(e) =>
                        setValues({ ...values, name: e.target.value })
                      }
                      required
                    />
                  </label>
                  {tools.includes("command") && (
                    <label>
                      Business name
                      <input
                        value={values.business_name}
                        onChange={(e) =>
                          setValues({
                            ...values,
                            business_name: e.target.value,
                          })
                        }
                        placeholder="Your business or studio"
                      />
                    </label>
                  )}
                  <label>
                    Time zone
                    <input
                      value={values.timezone}
                      onChange={(e) =>
                        setValues({ ...values, timezone: e.target.value })
                      }
                      list="timezones"
                      required
                    />
                    <datalist id="timezones">
                      <option value="Africa/Lagos" />
                      <option value="UTC" />
                      <option value="Europe/London" />
                      <option value="America/New_York" />
                      <option value="Africa/Nairobi" />
                    </datalist>
                  </label>
                  <label>
                    Appearance
                    <select
                      value={values.theme}
                      onChange={(e) =>
                        setValues({
                          ...values,
                          theme: e.target.value as ThemePreference,
                        })
                      }
                    >
                      <option value="light">Light</option>
                      <option value="system">Use device setting</option>
                      <option value="dark">Dark</option>
                    </select>
                  </label>
                </div>
              </section>
              <section className="panel settings-section">
                <SectionHeading title="Schedule" />
                <div className="settings-form-grid">
                  <WeekdayPicker
                    label="Working days"
                    days={days}
                    onChange={setDays}
                  />
                  <label>
                    Workday starts
                    <input
                      type="time"
                      value={values.work_start}
                      onChange={(e) =>
                        setValues({ ...values, work_start: e.target.value })
                      }
                      required
                    />
                  </label>
                  <label>
                    Workday ends
                    <input
                      type="time"
                      value={values.work_end}
                      onChange={(e) =>
                        setValues({ ...values, work_end: e.target.value })
                      }
                      required
                    />
                  </label>
                  {(tools.includes("brand") ||
                    data.work_spaces?.some((p) => p.kind === "brand")) && (
                    <label className="field-full">
                      Content platforms
                      <input
                        value={values.platforms}
                        onChange={(e) =>
                          setValues({ ...values, platforms: e.target.value })
                        }
                        required
                      />
                    </label>
                  )}
                  <label className="checkbox-field field-full">
                    <input
                      type="checkbox"
                      checked={values.auto_plan}
                      onChange={(e) =>
                        setValues({ ...values, auto_plan: e.target.checked })
                      }
                    />
                    <span>Recurring tasks</span>
                  </label>
                  {values.auto_plan && (
                    <label className="field-full">
                      Daily tasks (one per line)
                      <textarea
                        rows={7}
                        value={values.templates}
                        onChange={(e) =>
                          setValues({ ...values, templates: e.target.value })
                        }
                      />
                    </label>
                  )}
                  <label className="checkbox-field field-full">
                    <input
                      type="checkbox"
                      checked={values.notifications_enabled}
                      onChange={(e) =>
                        setValues({
                          ...values,
                          notifications_enabled: e.target.checked,
                        })
                      }
                    />
                    <span>Notification badge</span>
                  </label>
                </div>
              </section>
              <section className="panel settings-section">
                <details className="tool-options">
                  <summary>Workspace tools</summary>
                  {optionalNav.map((item) => (
                    <label key={item.page}>
                      <input
                        type="checkbox"
                        checked={tools.includes(item.page)}
                        onChange={(e) =>
                          setTools(
                            e.target.checked
                              ? [...tools, item.page]
                              : tools.filter((t) => t !== item.page),
                          )
                        }
                      />
                      <item.icon size={16} />
                      {item.label}
                    </label>
                  ))}
                </details>
              </section>
              <div className="settings-save">
                <span />
                <Button type="submit" variant="primary" disabled={saving}>
                  {saving ? "Saving…" : "Save preferences"}
                </Button>
              </div>
            </form>
          </div>
          <aside className="module-aside">
            <section className="panel side-panel compact-side">
              <SectionHeading
                title="Account"
                action={<LockKeyhole size={17} className="muted-icon" />}
              />
              <p className="side-small-copy">
                {auth.browserDemo
                  ? "Local preview"
                  : auth.previewEnabled
                    ? "You are using an isolated sandbox preview. Preview access is not private."
                    : `Signed in as ${auth.email}.`}
              </p>
              {!auth.browserDemo && (
                <Button icon={LogOut} onClick={logout} className="wide">
                  Sign out
                </Button>
              )}
            </section>
          </aside>
        </div>
      )}
      {tab === "cycles" && (
        <div className="settings-layout">
          <div className="settings-main">
            <section className="panel settings-section">
              <SectionHeading
                title="Operating cycles"
                action={
                  <Button
                    variant="primary"
                    icon={Plus}
                    onClick={() => openForm("rollover")}
                  >
                    Start new cycle
                  </Button>
                }
              />
              <div className="cycles-list">
                {cycles.map((item) => (
                  <div
                    className={`cycle-row ${item.id === cycle.id ? "selected" : ""}`}
                    key={item.id}
                  >
                    <button
                      className="cycle-row-main"
                      onClick={() => selectCycle(item.id)}
                    >
                      <span className="cycle-row-icon">
                        <CalendarIcon />
                      </span>
                      <span>
                        <strong>{displayMonth(item.month)}</strong>
                        <small>
                          {item.theme || "No theme set"} · {item.sales_target}{" "}
                          sales target
                        </small>
                      </span>
                    </button>
                    <Pill
                      tone={item.status === "active" ? "gold" : "neutral"}
                      dot
                    >
                      {item.status === "active" ? "Active" : "Archived"}
                    </Pill>
                    <Button onClick={() => openForm("cycle", asRecord(item))}>
                      Edit
                    </Button>
                  </div>
                ))}
              </div>
              <div className="settings-info">
                <Archive size={16} />
                <span>
                  Starting a new cycle archives the current one without deleting
                  its records. Ongoing projects, prospects, and content stay
                  available.
                </span>
              </div>
            </section>
            <section className="panel settings-section">
              <SectionHeading
                title={`${displayMonth(cycle.month)} objectives`}
                sub={cycle.objective || "No primary objective set."}
                action={
                  <button
                    className="plain-action"
                    onClick={() => openForm("cycle", asRecord(cycle))}
                  >
                    Edit goals <ArrowRight size={14} />
                  </button>
                }
              />
              <div className="objective-list">
                {cycle.objectives
                  .split("\n")
                  .filter(Boolean)
                  .map((line, index) => (
                    <div key={`${line}-${index}`}>
                      <span>{String(index + 1).padStart(2, "0")}</span>
                      {line}
                    </div>
                  ))}
                {!cycle.objectives.trim() && (
                  <div className="small-empty">
                    Add objectives for this cycle when you’re ready.
                  </div>
                )}
              </div>
            </section>
          </div>
          <aside className="module-aside">
            <section className="panel side-panel compact-side">
              <SectionHeading
                title="Cycle comparison"
                sub={
                  previous
                    ? `${displayMonth(previous.month)} → ${displayMonth(cycle.month)}`
                    : "No earlier cycle to compare yet."
                }
              />
              {previousTotals && (
                <>
                  <div className="side-counter">
                    <span>Paid sales</span>
                    <strong>
                      {previousTotals.sales} → {currentTotals.sales}
                    </strong>
                  </div>
                  <div className="side-counter">
                    <span>Revenue</span>
                    <strong>
                      {currency(previousTotals.revenue)} →{" "}
                      {currency(currentTotals.revenue)}
                    </strong>
                  </div>
                </>
              )}
            </section>
          </aside>
        </div>
      )}
      {tab === "products" && (
        <div className="settings-data">
          <div className="settings-main">
            {tools.includes("course") && (
              <section className="panel settings-section">
                <SectionHeading
                  title="Products & services"
                  action={
                    <Button icon={Plus} onClick={() => openForm("product")}>
                      Add product
                    </Button>
                  }
                />
                <div className="cycles-list">
                  {data.products
                    .filter((p) => !p.work_id)
                    .map((product) => (
                      <button
                        className="product-row"
                        key={product.id}
                        onClick={() => openForm("product", asRecord(product))}
                      >
                        <span className="record-icon accent">
                          <CircleDollarSign size={17} />
                        </span>
                        <span>
                          <strong>{product.name}</strong>
                          <small>
                            {product.description || "Digital product"} ·{" "}
                            {currency(product.price)}
                          </small>
                        </span>
                        <Pill tone={product.active ? "gold" : "neutral"}>
                          {product.active ? "Available" : "Archived"}
                        </Pill>
                        <ArrowRight size={15} />
                      </button>
                    ))}
                </div>
              </section>
            )}
            <section className="panel settings-section">
              <SectionHeading title="Your data" />
              <div className="data-export">
                <span className="side-panel-icon accent">
                  <Download size={18} />
                </span>
                <span>
                  <strong>Export a JSON backup</strong>
                  <small>
                    Includes your personal records and shared team work.
                    Passwords, sessions, and invitation secrets are never
                    exported. Keep a database backup for full recovery.
                  </small>
                </span>
                <Button icon={Download} onClick={exportData}>
                  Download backup
                </Button>
              </div>
            </section>
            {!auth.browserDemo && (
              <section className="panel settings-section danger-section">
                <SectionHeading
                  title="Delete account"
                  sub="This permanently removes your account and its records."
                />
                <form
                  className="danger-form"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    const password = String(form.get("password") || "");
                    const confirm = String(form.get("confirm") || "");
                    if (confirm !== "DELETE MY ACCOUNT") {
                      toast(
                        'Type "DELETE MY ACCOUNT" exactly to confirm.',
                        "error",
                      );
                      return;
                    }
                    if (
                      !window.confirm(
                        "Delete your account and all of its records permanently? This cannot be undone.",
                      )
                    )
                      return;
                    try {
                      await api("/account", {
                        method: "DELETE",
                        body: auth.googleOnly ? { credential: deletionCredential, confirm } : { password, confirm },
                      });
                      toast("Account deleted.");
                      await signOut();
                    } catch (error) {
                      toast(
                        error instanceof Error
                          ? error.message
                          : "Unable to delete account.",
                        "error",
                      );
                    }
                  }}
                >
                  {auth.googleOnly ? (
                    <div>
                      <GoogleButton onCredential={setDeletionCredential} />
                      {deletionCredential && <span role="status">Google account selected</span>}
                    </div>
                  ) : <PasswordField required autoComplete="current-password" />}
                  <label>
                    Type DELETE MY ACCOUNT
                    <input name="confirm" placeholder="DELETE MY ACCOUNT" />
                  </label>
                  <Button type="submit" variant="danger" disabled={auth.googleOnly && !deletionCredential}>
                    Delete my account
                  </Button>
                </form>
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
function CalendarIcon() {
  return (
    <span className="calendar-glyph">
      <span />
      <span />
      <span />
    </span>
  );
}
