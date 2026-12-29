import { useState, type FormEvent } from "react";
import { addDays, displayDate, weekStart } from "../lib/date";
import { asRecord, useApp } from "../lib/store";
import { enabledTools, projectData } from "../lib/workspace";
import { dayTasks } from "../lib/metrics";
import {
  Button,
  Checkbox,
  IconButton,
  Modal,
  PageHeader,
} from "../components/UI";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Target,
  CalendarDays,
  ArrowRight,
} from "lucide-react";
import {
  SOURCE_LABELS,
  asGoalLike,
  goalProgress,
  linkedTasks,
  weeklyGoalsFor,
  type GoalSource,
} from "../lib/goalProgress";
import type { MonthlyGoal, WeeklyGoal, Page } from "../types";

type Goal = MonthlyGoal | WeeklyGoal;
type Editor = {
  goal?: Goal;
  week?: string;
  parent?: string;
  projectId?: string;
};
const dateLabel = (date: string) =>
  displayDate(date, { month: "short", day: "numeric", year: "numeric" });

function GoalEditor({ editor, close }: { editor: Editor; close: () => void }) {
  const { data, create, update, today } = useApp();
  const { week, goal } = editor;
  const weekly = goal && "outcome" in goal ? goal : undefined;
  const long = goal && "title" in goal ? goal : undefined;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [source, setSource] = useState<GoalSource>(goal?.source ?? "manual");
  const [start, setStart] = useState(long ? (long.start_date ?? "") : today);
  const parents = data.monthly_goals.filter(
    (g) => g.status !== "archived" || g.id === weekly?.monthly_goal_id,
  );
  const projectKind = data.work_spaces?.find(
    (p) => p.id === (editor.projectId ?? goal?.workspace_id),
  )?.kind;
  const tools = enabledTools(data);
  const sourceTools: Partial<Record<GoalSource, Page>> = {
    sales: "course",
    revenue: "course",
    publishing: "brand",
    outreach: "pipeline",
    projects: "studio",
  };
  const sources = (Object.keys(SOURCE_LABELS) as GoalSource[]).filter(
    (s) =>
      s === goal?.source ||
      ["manual", "tasks"].includes(s) ||
      (projectKind
        ? sourceTools[s] === projectKind
        : tools.includes("command") ||
          tools.includes(sourceTools[s] ?? "command")),
  );
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save goal.");
    } finally {
      setBusy(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const value = (key: string) => String(fields.get(key) ?? "").trim();
    const title = value("title");
    if (!title) return setError("Enter a goal.");
    const progress = Number(value("progress"));
    const details = {
      source,
      target: Number(value("target")),
      unit: value("unit"),
      notes: value("notes"),
    };
    if (week) {
      const body = {
        ...details,
        workspace_id:
          parents.find((p) => p.id === value("parent"))?.workspace_id ??
          weekly?.workspace_id ??
          editor.projectId ??
          "personal",
        outcome: title,
        monthly_goal_id: value("parent") || null,
        current: progress,
      };
      return run(() =>
        weekly
          ? update("weekly_goals", weekly.id, body)
          : create("weekly_goals", {
              ...body,
              week_start: week,
              week_end: addDays(week, 6),
              priority: "medium",
              status: "active",
              visibility: "private",
            }),
      );
    }
    const body = {
      ...details,
      workspace_id: long?.workspace_id ?? editor.projectId ?? "personal",
      title,
      baseline: progress,
      start_date: start || null,
      end_date: value("deadline") || null,
    };
    return run(() =>
      long
        ? update("monthly_goals", long.id, body)
        : create("monthly_goals", {
            ...body,
            metric_type: "outcome",
            status: "active",
          }),
    );
  }
  function carry(goal: WeeklyGoal) {
    const next = addDays(goal.week_start, 7);
    if (
      !window.confirm(
        "Carry this goal to next week? Tasks stay on their original dates.",
      )
    )
      return;
    run(async () => {
      const {
        monthly_goal_id,
        outcome,
        target,
        unit,
        source,
        priority,
        visibility,
        notes,
      } = goal;
      await create("weekly_goals", {
        workspace_id: goal.workspace_id,
        monthly_goal_id,
        week_start: next,
        week_end: addDays(next, 6),
        outcome,
        target,
        unit,
        current: 0,
        source,
        priority,
        status: "active",
        visibility,
        notes,
      });
      await update("weekly_goals", goal.id, { status: "carried" });
    });
  }
  return (
    <Modal
      title={goal ? "Edit goal" : week ? "New weekly goal" : "New goal"}
      onClose={close}
    >
      <form className="dialog-form" onSubmit={submit}>
        <div className="form-grid">
          <label className="field-full">
            Goal
            <input
              name="title"
              autoFocus
              required
              defaultValue={weekly?.outcome ?? long?.title}
            />
          </label>
          {week ? (
            parents.length > 0 && (
              <label className="field-full">
                Part of
                <select
                  name="parent"
                  defaultValue={weekly?.monthly_goal_id ?? editor.parent ?? ""}
                >
                  <option value="">None</option>
                  {parents.map((g) => (
                    <option value={g.id} key={g.id}>
                      {g.title}
                    </option>
                  ))}
                </select>
              </label>
            )
          ) : (
            <>
              <label>
                Start
                <input
                  type="date"
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                />
              </label>
              <label>
                Deadline
                <input
                  name="deadline"
                  type="date"
                  min={start}
                  defaultValue={long?.end_date ?? ""}
                />
              </label>
            </>
          )}
        </div>
        <details className="plan-details">
          <summary>Progress and notes</summary>
          <div className="form-grid">
            <label>
              Track
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as GoalSource)}
              >
                {sources.map((s) => (
                  <option value={s} key={s}>
                    {SOURCE_LABELS[s]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Target
              <input
                name="target"
                type="number"
                step="any"
                min="0"
                required
                defaultValue={goal?.target ?? 1}
              />
            </label>
            <label>
              Unit
              <input name="unit" defaultValue={goal?.unit ?? "outcomes"} />
            </label>
            <label hidden={source !== "manual"}>
              Current
              <input
                name="progress"
                type="number"
                step="any"
                min="0"
                defaultValue={weekly?.current ?? long?.baseline ?? 0}
              />
            </label>
            <label className="field-full">
              Notes
              <textarea name="notes" defaultValue={goal?.notes} />
            </label>
          </div>
        </details>
        {weekly?.status === "active" && (
          <Button
            type="button"
            icon={ArrowRight}
            disabled={busy}
            onClick={() => carry(weekly)}
          >
            Carry to next week
          </Button>
        )}
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <div className="modal-footer">
          {goal ? (
            <Button
              type="button"
              variant="danger"
              disabled={busy}
              onClick={() =>
                run(() =>
                  update(week ? "weekly_goals" : "monthly_goals", goal.id, {
                    status: "archived",
                  }),
                )
              }
            >
              Archive
            </Button>
          ) : (
            <span />
          )}
          <Button type="submit" variant="primary" disabled={busy}>
            {goal ? "Save" : "Add goal"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function GoalRow({ goal, edit }: { goal: Goal; edit: (e: Editor) => void }) {
  const { data, update, toast, openForm, today } = useApp();
  const weekly = "outcome" in goal;
  const title = weekly ? goal.outcome : goal.title;
  const done = goal.status === "completed";
  const children = weekly
    ? []
    : weeklyGoalsFor(data, goal.id).filter((g) => g.status !== "archived");
  const tasks = weekly
    ? linkedTasks(data, goal.id)
    : children.flatMap((g) => linkedTasks(data, g.id));
  const project = data.work_spaces?.find((p) => p.id === goal.workspace_id);
  const p = goalProgress(
    project ? projectData(data, project.id) : data,
    asGoalLike(goal),
    tasks.map((t) => t.id),
  );
  const manual = goal.source === "manual" && goal.target === 1;
  const parent =
    weekly && data.monthly_goals.find((g) => g.id === goal.monthly_goal_id);
  const week = weekly ? goal.week_start : undefined;
  async function toggle() {
    try {
      const progress = manual
        ? { [weekly ? "current" : "baseline"]: done ? 0 : 1 }
        : {};
      await update(weekly ? "weekly_goals" : "monthly_goals", goal.id, {
        ...progress,
        status: done ? "active" : "completed",
      });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Unable to save.", "error");
    }
  }
  return (
    <div className="goal-entry">
      <div className="plan-row">
        {goal.status === "carried" ? (
          <ArrowRight size={16} />
        ) : (
          <Checkbox
            checked={done}
            label={(done ? "Reopen " : "Complete ") + title}
            onChange={toggle}
          />
        )}
        <button className="plan-title" onClick={() => edit({ goal, week })}>
          <span className={done ? "struck" : ""}>{title}</span>
          {!weekly && project && <small>{project.title}</small>}
          {parent && <small>{parent.title}</small>}
          {weekly && goal.visibility === "team" && <small>Team</small>}
        </button>
        {!manual && (
          <span>
            {p.unit === "₦" ? "₦" : ""}
            {p.numerator.toLocaleString()} / {p.unit === "₦" ? "₦" : ""}
            {p.denominator.toLocaleString()} {p.unit === "₦" ? "" : p.unit}
          </span>
        )}
        {!weekly && goal.end_date && <time>{dateLabel(goal.end_date)}</time>}
        {!done && goal.status !== "carried" && (
          <IconButton
            icon={Plus}
            label={(weekly ? "Add task to " : "Add weekly goal to ") + title}
            onClick={() =>
              weekly
                ? openForm("task", undefined, {
                    weekly_goal_id: goal.id,
                    work_id: project?.id ?? "",
                    due_date: weekStart(today) === week ? today : week,
                  })
                : edit({
                    week: weekStart(today),
                    parent: goal.id,
                    projectId: goal.workspace_id,
                  })
            }
          />
        )}
      </div>
      {weekly
        ? tasks.map((t) => (
            <button
              key={t.id}
              className="linked-item"
              onClick={() => openForm("task", asRecord(t))}
            >
              <span className={t.status === "done" ? "struck" : ""}>
                {t.title}
              </span>
              {displayDate(t.due_date)}
            </button>
          ))
        : children.map((g) => (
            <button
              key={g.id}
              className="linked-item"
              onClick={() => edit({ goal: g, week: g.week_start })}
            >
              <span className={g.status === "completed" ? "struck" : ""}>
                {g.outcome}
              </span>
              {displayDate(g.week_start)} – {displayDate(g.week_end)}
            </button>
          ))}
    </div>
  );
}

export default function Goals({ projectId }: { projectId?: string }) {
  const { data } = useApp();
  const [editor, edit] = useState<Editor>();
  const goals = data.monthly_goals.filter(
    (g) =>
      g.status !== "archived" && (!projectId || g.workspace_id === projectId),
  );
  return (
    <div className="page-wrap planner">
      <PageHeader
        title="Goals"
        actions={
          <Button
            variant="primary"
            icon={Plus}
            onClick={() => edit({ projectId })}
          >
            New goal
          </Button>
        }
      />
      <section className="panel plan-list">
        {goals.length ? (
          goals.map((goal) => <GoalRow key={goal.id} goal={goal} edit={edit} />)
        ) : (
          <div className="plan-empty">
            <Target size={30} strokeWidth={1.5} />
            No goals yet
          </div>
        )}
      </section>
      {editor && <GoalEditor editor={editor} close={() => edit(undefined)} />}
    </div>
  );
}

export function Week() {
  const { today, data, openForm, update, toast } = useApp();
  const [week, setWeek] = useState(weekStart(today));
  const [editor, edit] = useState<Editor>();
  const goals = data.weekly_goals.filter(
    (g) => g.week_start === week && g.status !== "archived",
  );
  return (
    <div className="page-wrap planner">
      <PageHeader
        title="Week"
        actions={
          <Button icon={Plus} variant="primary" onClick={() => edit({ week })}>
            Weekly goal
          </Button>
        }
      />
      <div className="plan-head">
        <CalendarDays size={18} />
        <h2>
          {displayDate(week)} – {dateLabel(addDays(week, 6))}
        </h2>
        <IconButton
          icon={ChevronLeft}
          label="Previous week"
          onClick={() => setWeek(addDays(week, -7))}
        />
        <button
          className="plain-action"
          onClick={() => setWeek(weekStart(today))}
        >
          This week
        </button>
        <IconButton
          icon={ChevronRight}
          label="Next week"
          onClick={() => setWeek(addDays(week, 7))}
        />
      </div>
      {goals.length > 0 && (
        <section className="panel plan-list">
          {goals.map((g) => (
            <GoalRow key={g.id} goal={g} edit={edit} />
          ))}
        </section>
      )}
      <section className="panel week-list">
        {Array.from({ length: 7 }, (_, i) => {
          const day = addDays(week, i);
          const label = displayDate(day, { weekday: "long" });
          const tasks = dayTasks(data, day);
          return (
            <div key={day} className="week-line">
              <h3 className={day === today ? "is-today" : ""}>
                {label} <time>{Number(day.slice(-2))}</time>
              </h3>
              <div>
                {tasks.map((t) => (
                  <div key={t.id} className="plan-row">
                    <Checkbox
                      checked={t.status === "done"}
                      label={
                        (t.status === "done" ? "Reopen " : "Complete ") +
                        t.title
                      }
                      onChange={() =>
                        update("tasks", t.id, {
                          status: t.status === "done" ? "todo" : "done",
                        }).catch((e) => toast(e.message, "error"))
                      }
                    />
                    <button
                      className="plan-title"
                      onClick={() => openForm("task", asRecord(t))}
                    >
                      <span className={t.status === "done" ? "struck" : ""}>
                        {t.title}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
              <IconButton
                icon={Plus}
                label={"Add task for " + label}
                onClick={() => openForm("task", undefined, { due_date: day })}
              />
            </div>
          );
        })}
      </section>
      {editor && <GoalEditor editor={editor} close={() => edit(undefined)} />}
    </div>
  );
}
