import {
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  ListTodo,
  Plus,
  Radio,
  Sparkles,
} from "lucide-react";
import { asRecord, useApp } from "../lib/store";
import { displayDate, displayMonth, weekdayNames } from "../lib/date";
import {
  currency,
  cycleMetrics,
  isOpenTask,
  percentage,
  projectOverview,
} from "../lib/metrics";
import {
  Button,
  Checkbox,
  EmptyState,
  SectionHeading,
  TextLink,
} from "../components/UI";
import type { Page, Task } from "../types";

import TaskActivity from "../components/TaskActivity";
function compactTarget(total: number) {
  if (total >= 1000000 && total % 10000 === 0)
    return "₦" + total / 1000000 + "M";
  if (total >= 10000 && total % 1000 === 0) return "₦" + total / 1000 + "K";
  return currency(total);
}

export default function Dashboard() {
  const { data, cycle, today, setPage, openForm, update, toast } = useApp();
  const metrics = cycleMetrics(data, cycle, today);
  const courseDays = cycle.course_days
    .split(",")
    .filter(Boolean)
    .map((day) => weekdayNames[Number(day)])
    .filter(Boolean)
    .join(" · ");
  const priorities = [...metrics.tasks]
    .sort((a, b) => {
      const rank = { high: 0, medium: 1, low: 2 };
      return (
        Number(a.status === "done") - Number(b.status === "done") ||
        rank[a.priority] - rank[b.priority] ||
        a.sort_order - b.sort_order
      );
    })
    .slice(0, 5);
  const remaining = metrics.tasks.length - metrics.done;
  const urgent = metrics.tasks.filter(
    (t) => t.priority === "high" && t.status !== "done",
  ).length;
  const {
    active: activeProjects,
    completed: completedProjects,
    total: totalProjects,
    activePercent,
  } = projectOverview(data.projects);
  const projectRing = totalProjects
    ? `conic-gradient(var(--chart-active) 0% ${activePercent}%, var(--chart-completed) ${activePercent}% 100%)`
    : "var(--progress-ring)";
  const upcomingSession = data.chapter_sessions
    .filter(
      (item) =>
        item.session_date >= today &&
        !["Completed", "Archived"].includes(item.status),
    )
    .sort((a, b) => a.session_date.localeCompare(b.session_date))[0];
  const followups = [
    ...data.prospects
      .filter(
        (item) =>
          item.follow_up_date &&
          !["Won", "Lost", "Not a fit"].includes(item.status),
      )
      .map((item) => ({
        id: item.id,
        title: item.company,
        date: item.follow_up_date!,
        category: "Prospect follow-up",
        page: "pipeline" as Page,
      })),
    ...data.leads
      .filter(
        (item) =>
          item.follow_up_date &&
          !["Converted", "Not interested"].includes(item.status),
      )
      .map((item) => ({
        id: item.id,
        title: item.name,
        date: item.follow_up_date!,
        category: "Course enquiry",
        page: "course" as Page,
      })),
    ...data.projects
      .filter((item) => item.deadline && item.stage !== "Completed")
      .map((item) => ({
        id: item.id,
        title: item.title,
        date: item.deadline!,
        category: "Project deadline",
        page: "studio" as Page,
      })),
    ...data.tasks
      .filter(
        (item) => item.due_date && item.due_date > today && isOpenTask(item),
      )
      .map((item) => ({
        id: item.id,
        title: item.title,
        date: item.due_date!,
        category: "Task",
        page: "day" as Page,
      })),
  ]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 4);

  async function toggle(task: Task) {
    try {
      await update("tasks", task.id, {
        status: task.status === "done" ? "todo" : "done",
      });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not update task.", "error");
    }
  }

  return (
    <div className="dashboard-page">
      {cycle.status === "active" && today.slice(0, 7) > cycle.month && (
        <div className="rollover-prompt">
          <span>
            <CalendarClock size={17} />
            <span>
              <strong>A new month is here.</strong> Your previous cycle is safe.
              Set up your next one when you’re ready.
            </span>
          </span>
          <button onClick={() => openForm("rollover")}>
            Start a new cycle <ArrowRight size={14} />
          </button>
        </div>
      )}

      <section className="summary-grid" aria-label="Progress overview">
        {[
          {
            label: "Course sales",
            value: metrics.sales,
            target: cycle.sales_target,
            page: "course" as const,
          },
          {
            label: "Revenue",
            value: metrics.revenue,
            target: cycle.revenue_target,
            page: "course" as const,
            money: true,
          },
          {
            label: "Outreach today",
            value: metrics.outreach,
            target: cycle.outreach_target,
            page: "pipeline" as const,
          },
          {
            label: "Projects this week",
            value: metrics.projectsDone,
            target: cycle.projects_target,
            page: "studio" as const,
          },
        ].map(({ label, value, target, page, money }) => (
          <button
            key={label}
            className="panel summary-item"
            onClick={() => setPage(page)}
          >
            <span>
              {label}
              <ArrowUpRight size={17} />
            </span>
            <strong>{money ? currency(value) : value}</strong>
            {target > 0 && (
              <small title={money ? currency(target) : undefined}>
                {" "}
                of {money ? compactTarget(target) : target}
              </small>
            )}
            {target > 0 && (
              <div className="summary-track" aria-hidden="true">
                <div
                  style={{
                    width: Math.min(100, percentage(value, target)) + "%",
                  }}
                />
              </div>
            )}
          </button>
        ))}
      </section>
      <div className="dashboard-board">
        <TaskActivity />
        <section className="panel daily-card">
          <div className="dashboard-title">
            <h2>Daily progress</h2>
            <button aria-label="Open Today" onClick={() => setPage("day")}>
              <ArrowUpRight size={17} />
            </button>
          </div>
          <div className="daily-arc">
            <svg viewBox="0 0 240 128" aria-hidden="true">
              <path d="M12 116a108 108 0 0 1 216 0" pathLength="100" />
              {metrics.done > 0 && (
                <path
                  className="arc-value"
                  d="M12 116a108 108 0 0 1 216 0"
                  pathLength="100"
                  strokeDasharray={
                    percentage(metrics.done, metrics.tasks.length) + " 100"
                  }
                />
              )}
            </svg>
            <strong>{percentage(metrics.done, metrics.tasks.length)}%</strong>
          </div>
          <div className="daily-breakdown">
            <div>
              Completed<strong>{metrics.done}</strong>
            </div>
            <div>
              Remaining<strong>{remaining}</strong>
            </div>
            <div>
              High priority<strong>{urgent}</strong>
            </div>
          </div>
        </section>
        <section className="panel dashboard-tasks" aria-label="Today’s tasks">
          <div className="dashboard-title task-title">
            <h2>Today’s tasks</h2>
            <span
              aria-label={
                metrics.done + " of " + metrics.tasks.length + " completed"
              }
            >
              {metrics.done}/{metrics.tasks.length}
            </span>
            <Button onClick={() => setPage("day")}>View all</Button>
            <Button
              variant="primary"
              icon={Plus}
              onClick={() => openForm("task")}
            >
              Add task
            </Button>
          </div>
          {priorities.length > 0 && (
            <div className="task-columns">
              <span>Task name</span>
              <span>Category</span>
              <span>Priority</span>
              <span>Estimate</span>
            </div>
          )}
          <div className="dashboard-task-list">
            {priorities.length ? (
              priorities.map((task) => (
                <div className="dashboard-task" key={task.id}>
                  <Checkbox
                    checked={task.status === "done"}
                    onChange={() => toggle(task)}
                    label={
                      (task.status === "done" ? "Reopen " : "Complete ") +
                      task.title
                    }
                  />
                  <button
                    className="dashboard-task-copy"
                    onClick={() => openForm("task", asRecord(task))}
                  >
                    <strong
                      className={task.status === "done" ? "completed" : ""}
                    >
                      {task.title}
                    </strong>
                  </button>
                  <span className="task-category">
                    <i className="task-dot" data-category={task.category} />
                    {task.category}
                  </span>
                  <span
                    className="dashboard-task-priority"
                    data-level={task.status === "done" ? "done" : task.priority}
                  >
                    {task.status === "done" ? "Done" : task.priority}
                  </span>
                  <span className="task-estimate">
                    {task.estimated_minutes
                      ? task.estimated_minutes + " min"
                      : "—"}
                  </span>
                </div>
              ))
            ) : (
              <EmptyState icon={ListTodo} title="No tasks for today" />
            )}
          </div>
        </section>
        <section className="panel dashboard-upcoming">
          <SectionHeading
            title="Coming up"
            action={<CalendarClock size={17} className="muted-icon" />}
          />
          {followups.length ? (
            <div className="dashboard-upcoming-list">
              {followups.map((item) => (
                <button
                  key={`${item.page}-${item.id}`}
                  onClick={() => setPage(item.page)}
                >
                  <span className="dashboard-date-tile">
                    <strong>
                      {displayDate(item.date, { day: "numeric" })}
                    </strong>
                    <small>{displayDate(item.date, { month: "short" })}</small>
                  </span>
                  <span className="dashboard-upcoming-copy">
                    <strong>{item.title}</strong>
                    <small>
                      {item.category}
                      {item.date < today ? " · overdue" : ""}
                    </small>
                  </span>
                  <ChevronRight size={15} />
                </button>
              ))}
            </div>
          ) : (
            <div className="dashboard-upcoming-empty">
              <span>
                <CalendarClock size={19} />
              </span>
              <strong>All clear for now</strong>
              <p>Deadlines and follow-ups will appear here.</p>
            </div>
          )}
        </section>
      </div>
      <div className="dashboard-more">
        <section className="panel project-overview">
          <SectionHeading
            title="Project overview"
            action={
              <TextLink onClick={() => setPage("studio")} arrow={false}>
                View all
              </TextLink>
            }
          />
          <div className="project-overview-body">
            <div
              className="project-ring"
              style={{ background: projectRing }}
              role="img"
              aria-label={`${totalProjects} total projects: ${activeProjects.length} active and ${completedProjects} completed`}
            >
              <div>
                <strong>{totalProjects}</strong>
                <span>projects</span>
              </div>
            </div>
            <div className="project-legend">
              <div>
                <span className="legend-dot active" />
                <span>Active</span>
                <strong>{activeProjects.length}</strong>
              </div>
              <div>
                <span className="legend-dot complete" />
                <span>Completed</span>
                <strong>{completedProjects}</strong>
              </div>
            </div>
          </div>
          {activeProjects.length ? (
            <div className="project-preview-list">
              {activeProjects.slice(0, 2).map((project) => (
                <button
                  key={project.id}
                  onClick={() => openForm("project", asRecord(project))}
                >
                  <span>
                    <strong>{project.title}</strong>
                    <small>{project.stage}</small>
                  </span>
                  <ChevronRight size={15} />
                </button>
              ))}
            </div>
          ) : (
            <button
              className="dashboard-panel-link"
              onClick={() => openForm("project")}
            >
              <span>
                {totalProjects
                  ? "Start another project"
                  : "Create your first project"}
              </span>
              <Plus size={15} />
            </button>
          )}
        </section>

        <section className="panel next-chapter-card">
          <div className="next-chapter-top">
            <span>
              <Radio size={18} />
            </span>
            <small>NEXT CHAPTER</small>
          </div>
          {upcomingSession ? (
            <>
              <h2>{upcomingSession.title}</h2>
              <p>
                {displayDate(upcomingSession.session_date)}
                {upcomingSession.guest
                  ? ` · With ${upcomingSession.guest}`
                  : ` · ${upcomingSession.status}`}
              </p>
              <button onClick={() => setPage("chapter")}>
                Open Next Chapter <ArrowRight size={14} />
              </button>
            </>
          ) : (
            <>
              <h2>No upcoming session</h2>
              <p>Usually scheduled on {weekdayNames[cycle.session_day]}s</p>
              <button onClick={() => openForm("session")}>
                Plan a session <ArrowRight size={14} />
              </button>
            </>
          )}
        </section>
        <section className="panel cycle-focus-card">
          <div className="cycle-focus-top">
            <span className="cycle-focus-icon">
              <Sparkles size={17} />
            </span>
            <span>{displayMonth(cycle.month).toUpperCase()} CYCLE</span>
            <button
              aria-label="Edit cycle goals"
              onClick={() => openForm("cycle", asRecord(cycle))}
            >
              <ArrowUpRight size={16} />
            </button>
          </div>
          <h2>{cycle.theme || "Set your focus"}</h2>
          <p>
            {cycle.objective ||
              "Give this cycle a clear direction by adding an objective."}
          </p>
          <button
            className="cycle-focus-link"
            onClick={() => openForm("cycle", asRecord(cycle))}
          >
            Edit cycle goals <ArrowRight size={14} />
          </button>
        </section>
      </div>
      <details className="panel goal-engine-panel">
        <summary>
          <span>{displayMonth(cycle.month)} targets</span>
          <ChevronDown size={18} />
        </summary>
        <div className="goal-engine-grid">
          <div className="goal-engine-item">
            <strong>Course sales</strong>
            <b>
              {metrics.sales} / {cycle.sales_target} sales
            </b>
            <div className="goal-engine-track">
              <span
                style={{
                  width: percentage(metrics.sales, cycle.sales_target) + "%",
                }}
              />
            </div>
            <small>
              {Math.max(0, cycle.sales_target - metrics.sales)} sales remaining
              · {Math.ceil(cycle.sales_target / 4.35)} per week on average
            </small>
          </div>
          <div className="goal-engine-item">
            <strong>Revenue target</strong>
            <b>
              {currency(metrics.revenue)} / {currency(cycle.revenue_target)}
            </b>
            <div className="goal-engine-track">
              <span
                style={{
                  width:
                    percentage(metrics.revenue, cycle.revenue_target) + "%",
                }}
              />
            </div>
            <small>
              {currency(Math.max(0, cycle.revenue_target - metrics.revenue))}{" "}
              remaining
            </small>
          </div>
          <div className="goal-engine-item">
            <strong>Client acquisition</strong>
            <b>
              {metrics.outreach} / {cycle.outreach_target} actions today
            </b>
            <div className="goal-engine-track">
              <span
                style={{
                  width:
                    percentage(metrics.outreach, cycle.outreach_target) + "%",
                }}
              />
            </div>
            <small>
              {cycle.outreach_target} targeted outreach actions daily, recorded
              as they happen
            </small>
          </div>
          <div className="goal-engine-item">
            <strong>Creative production</strong>
            <b>
              {metrics.projectsDone} / {cycle.projects_target} projects this
              week
            </b>
            <div className="goal-engine-track">
              <span
                style={{
                  width:
                    percentage(metrics.projectsDone, cycle.projects_target) +
                    "%",
                }}
              />
            </div>
            <small>Weekly production target for this cycle</small>
          </div>
          <div className="goal-engine-item">
            <strong>Next Chapter content</strong>
            <b>{cycle.chapter_content_target} substantial pieces weekly</b>
            <small>
              Editorial target and {weekdayNames[cycle.session_day]} session
              rhythm for this cycle
            </small>
          </div>
          <div className="goal-engine-item">
            <strong>Weekly visibility</strong>
            <b>{courseDays || "No publishing days selected"}</b>
            <small>Course content days for this cycle</small>
          </div>
          <div className="goal-engine-item">
            <strong>Next Chapter guest pipeline</strong>
            <b>Confirm at least 7 days ahead</b>
            <small>
              Guest outreach and session planning on Sunday; confirmation
              reminder one week before the scheduled session
            </small>
          </div>
          <div className="goal-engine-item">
            <strong>Job and client pipeline</strong>
            <b>Review your opportunities</b>
            <small>
              Track saved leads and job listings; outreach is always manual
            </small>
          </div>
        </div>
      </details>
    </div>
  );
}
