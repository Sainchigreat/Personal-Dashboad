import { enabledTools } from "../lib/workspace";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  NotebookPen,
  Focus,
  Ellipsis,
  Pencil,
  Plus,
} from "lucide-react";
import { asRecord, useApp } from "../lib/store";
import { addDays, displayDate, weekStart } from "../lib/date";
import { dayTasks, isOpenTask, percentage } from "../lib/metrics";
import type { Task } from "../types";
import { TeamDaySection } from "../components/TeamWork";
import {
  Button,
  Checkbox,
  IconButton,
  Modal,
  Pill,
  Progress,
  SectionHeading,
} from "../components/UI";

function formatMinutes(value: number) {
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  return hours ? `${hours}h${minutes ? ` ${minutes}m` : ""}` : `${minutes}m`;
}
export default function MyDay() {
  const {
    data,
    cycle,
    today,
    openForm,
    update,
    create,
    batchUpdate,
    toast,
    setPage,
  } = useApp();
  const [day, setDay] = useState(today);
  const [focus, setFocus] = useState(false);
  const [saving, setSaving] = useState(false);
  const note = data.daily_notes.find((item) => item.day === day);
  const [notes, setNotes] = useState({
    wins: "",
    blockers: "",
    lessons: "",
    tomorrow: "",
  });
  useEffect(() => {
    setNotes({
      wins: note?.wins || "",
      blockers: note?.blockers || "",
      lessons: note?.lessons || "",
      tomorrow: note?.tomorrow || "",
    });
  }, [day, note?.id, note?.updated_at]);
  const tasks = dayTasks(data, day);
  const done = tasks.filter((task) => task.status === "done").length;
  const open = tasks.filter(isOpenTask);
  const totalMinutes = tasks
    .filter((task) => task.status !== "cancelled")
    .reduce((sum, task) => sum + task.estimated_minutes, 0);
  const priorities = tasks
    .filter((task) => task.priority === "high")
    .slice(0, 3);
  const unscheduled = data.tasks.filter(
    (task) => !task.due_date && isOpenTask(task),
  );
  const workMinutes = (value: string) => {
    const [h, m] = value.split(":").map(Number);
    return h * 60 + m;
  };
  const available = Math.max(
    0,
    workMinutes(data.settings.work_end) - workMinutes(data.settings.work_start),
  );
  async function patch(task: Task, values: Record<string, unknown>) {
    try {
      await update("tasks", task.id, values);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Unable to update task.", "error");
    }
  }
  async function move(task: Task, direction: -1 | 1) {
    const index = tasks.findIndex((item) => item.id === task.id);
    const to = index + direction;
    if (to < 0 || to >= tasks.length) return;
    const reordered = [...tasks];
    [reordered[index], reordered[to]] = [reordered[to], reordered[index]];
    try {
      await batchUpdate(
        "tasks",
        reordered.map((item, i) => ({ id: item.id, data: { sort_order: i } })),
      );
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Unable to reorder tasks.",
        "error",
      );
    }
  }
  async function carry() {
    if (
      !open.length ||
      !window.confirm(
        `Move ${open.length} unfinished task${open.length === 1 ? "" : "s"} to ${displayDate(addDays(day, 1))}?`,
      )
    )
      return;
    try {
      await batchUpdate(
        "tasks",
        open.map((task) => ({
          id: task.id,
          data: { due_date: addDays(day, 1) },
        })),
      );
      toast("Unfinished tasks moved to the next day.");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Unable to move tasks.", "error");
    }
  }
  async function saveNotes(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      if (note) await update("daily_notes", note.id, notes);
      else await create("daily_notes", { day, ...notes });
      setReflect(false);
      toast("Reflection saved.");
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Unable to save reflection.",
        "error",
      );
    } finally {
      setSaving(false);
    }
  }
  const addTask = () =>
    openForm("task", undefined, {
      due_date: day,
      cycle_id: day.startsWith(cycle.month) ? cycle.id : "",
    });
  const [actionsFor, showActions] = useState("");
  const renderTask = (task: Task, index: number) => (
    <div
      className={`day-task ${task.status === "done" ? "is-done" : ""}`}
      key={task.id}
    >
      <Checkbox
        checked={task.status === "done"}
        label={`${task.status === "done" ? "Reopen" : "Complete"} ${task.title}`}
        onChange={() =>
          patch(task, { status: task.status === "done" ? "todo" : "done" })
        }
      />
      <button
        className="day-task-main"
        onClick={() => openForm("task", asRecord(task))}
      >
        <strong>{task.title}</strong>
        {(task.scheduled_time ||
          task.estimated_minutes > 0 ||
          task.actual_minutes > 0) && (
          <span>
            {[
              task.scheduled_time,
              task.estimated_minutes > 0 &&
                formatMinutes(task.estimated_minutes),
              task.actual_minutes > 0 &&
                formatMinutes(task.actual_minutes) + " actual",
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        )}
      </button>
      {task.priority === "high" && <Pill tone="accent">High</Pill>}
      <IconButton
        className="mobile-task-menu"
        icon={Ellipsis}
        label={"Actions for " + task.title}
        onClick={() => showActions(actionsFor === task.id ? "" : task.id)}
      />
      <div
        className={
          actionsFor === task.id ? "task-actions expanded" : "task-actions"
        }
      >
        <IconButton
          icon={ArrowUp}
          label="Move task up"
          onClick={() => move(task, -1)}
          disabled={index === 0}
        />
        <IconButton
          icon={ArrowDown}
          label="Move task down"
          onClick={() => move(task, 1)}
          disabled={index === tasks.length - 1}
        />
        <IconButton
          icon={CalendarClock}
          label="Move to tomorrow"
          onClick={() => patch(task, { due_date: addDays(day, 1) })}
        />
        <IconButton
          icon={Pencil}
          label="Edit task"
          onClick={() => openForm("task", asRecord(task))}
        />
      </div>
    </div>
  );

  const [title, setTitle] = useState("");
  const [adding, setAdding] = useState(false);
  const [reflect, setReflect] = useState(false);
  const week = weekStart(day);
  const weekGoals = data.weekly_goals.filter(
    (g) => g.week_start === week && g.status === "active",
  );
  const [goal, setGoal] = useState("");
  const goalId = weekGoals.some((g) => g.id === goal) ? goal : "";
  async function add(event: FormEvent) {
    event.preventDefault();
    if (!title.trim() || adding) return;
    setAdding(true);
    try {
      await create("tasks", {
        title: title.trim(),
        priority: "medium",
        status: "todo",
        category: "Personal",
        due_date: day,
        weekly_goal_id: goalId || null,
        work_id:
          data.work_spaces?.find(
            (p) =>
              p.id === weekGoals.find((g) => g.id === goalId)?.workspace_id,
          )?.id ?? null,
        cycle_id: day.startsWith(cycle.month) ? cycle.id : null,
        sort_order: Math.max(-1, ...tasks.map((t) => t.sort_order)) + 1,
      });
      setTitle("");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Unable to add task.", "error");
    } finally {
      setAdding(false);
    }
  }
  return (
    <div className="page-wrap planner">
      <div className="plan-head">
        <h1>
          {day === today ? "Today" : displayDate(day, { weekday: "long" })}
        </h1>
        <time>
          {displayDate(day, { month: "long", day: "numeric", year: "numeric" })}
        </time>
        <div className="plan-controls">
          <IconButton
            icon={ChevronLeft}
            label="Previous week"
            onClick={() => setDay(addDays(day, -7))}
          />
          {day !== today && (
            <button className="plain-action" onClick={() => setDay(today)}>
              Today
            </button>
          )}
          <label className="jump-day">
            <CalendarDays size={17} />
            <input
              aria-label="Go to date"
              type="date"
              value={day}
              onChange={(e) => {
                if (e.target.value) setDay(e.target.value);
              }}
            />
          </label>
          <IconButton
            icon={ChevronRight}
            label="Next week"
            onClick={() => setDay(addDays(day, 7))}
          />
        </div>
      </div>
      <section className="panel agenda">
        <div className="date-strip">
          {Array.from({ length: 7 }, (_, i) => {
            const d = addDays(week, i);
            return (
              <button
                key={d}
                aria-label={displayDate(d, {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                })}
                aria-pressed={d === day}
                aria-current={d === today ? "date" : undefined}
                onClick={() => setDay(d)}
              >
                {displayDate(d, { weekday: "short" })}
                <strong>{Number(d.slice(-2))}</strong>
                {dayTasks(data, d).some(isOpenTask) && <i />}
              </button>
            );
          })}
        </div>
        <div className="plan-body">
          <div className="plan-head">
            <h2>Tasks</h2>
            {tasks.length > 0 && (
              <span className="plan-count">
                {done} / {tasks.length}
              </span>
            )}
            {priorities.length > 0 && (
              <Button
                variant="ghost"
                icon={Focus}
                onClick={() => setFocus(!focus)}
              >
                {focus ? "Show all" : "Focus"}
              </Button>
            )}
            <IconButton
              icon={CalendarClock}
              label="Schedule a task"
              onClick={addTask}
            />
          </div>
          {tasks.length > 0 && (
            <Progress value={percentage(done, tasks.length)} />
          )}
          {(focus && priorities.length ? priorities : tasks).map((t) =>
            renderTask(t, tasks.indexOf(t)),
          )}
          <form onSubmit={add} className="plan-add">
            <Plus size={18} />
            <input
              aria-label="Task"
              placeholder="Add a task"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={adding}
            />
            {weekGoals.length > 0 && (
              <select
                aria-label="Weekly goal"
                value={goalId}
                onChange={(e) => setGoal(e.target.value)}
              >
                <option value="">Weekly goal</option>
                {weekGoals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.outcome}
                  </option>
                ))}
              </select>
            )}
            <Button type="submit" variant="primary" disabled={adding}>
              Add
            </Button>
          </form>
          {totalMinutes > 0 && (
            <div className="time-caption">
              <span>{formatMinutes(totalMinutes)} planned</span>
              <span>{formatMinutes(available)} available</span>
            </div>
          )}
        </div>
      </section>
      <div className="plan-footer">
        <Button
          variant="ghost"
          icon={NotebookPen}
          onClick={() => setReflect(true)}
        >
          Daily reflection
        </Button>
        {open.length > 0 && (
          <Button variant="ghost" icon={ArrowRight} onClick={carry}>
            Move unfinished to tomorrow
          </Button>
        )}
      </div>
      {unscheduled.length > 0 && (
        <section className="panel task-panel">
          <SectionHeading title="Unscheduled" />
          <div className="day-task-list">
            {unscheduled.map((task) => (
              <div className="unscheduled-row" key={task.id}>
                <span>{task.title}</span>
                <Button onClick={() => patch(task, { due_date: day })}>
                  Plan for this day
                </Button>
              </div>
            ))}
          </div>
        </section>
      )}

      {enabledTools(data).includes("team") && (
        <TeamDaySection day={day} onOpenTeam={() => setPage("team")} />
      )}
      {reflect && (
        <Modal title="Daily reflection" onClose={() => setReflect(false)}>
          <form onSubmit={saveNotes} className="reflection-form dialog-form">
            <div className="reflection-grid">
              <label>
                Today’s wins
                <textarea
                  rows={3}
                  value={notes.wins}
                  onChange={(event) =>
                    setNotes({ ...notes, wins: event.target.value })
                  }
                />
              </label>
              <label>
                Blockers
                <textarea
                  rows={3}
                  value={notes.blockers}
                  onChange={(event) =>
                    setNotes({ ...notes, blockers: event.target.value })
                  }
                />
              </label>
              <label>
                Lessons
                <textarea
                  rows={3}
                  value={notes.lessons}
                  onChange={(event) =>
                    setNotes({ ...notes, lessons: event.target.value })
                  }
                />
              </label>
              <label>
                Tomorrow’s first action
                <textarea
                  rows={3}
                  value={notes.tomorrow}
                  onChange={(event) =>
                    setNotes({ ...notes, tomorrow: event.target.value })
                  }
                />
              </label>
            </div>
            <div className="reflection-footer">
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? "Saving…" : "Save reflection"}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
