import { enabledTools } from "../lib/workspace";
import { useEffect, useState, type FormEvent } from "react";
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Clapperboard,
  FileText,
  MessageCircle,
  Radio,
  Send,
  Target,
  UsersRound,
} from "lucide-react";
import { useApp } from "../lib/store";
import {
  addDays,
  displayDate,
  inRange,
  localDateTime,
  weekStart,
} from "../lib/date";
import { currency, isOpenTask, weekMetrics } from "../lib/metrics";
import {
  Button,
  IconButton,
  PageHeader,
  SectionHeading,
} from "../components/UI";

export default function Review() {
  const { data, today, create, update, toast } = useApp();
  const [week, setWeek] = useState(weekStart(today));
  const [saving, setSaving] = useState(false);
  const end = addDays(week, 6);
  const metrics = weekMetrics(data, week);
  const previous = weekMetrics(data, addDays(week, -7));
  const review = data.weekly_reviews.find((item) => item.week_start === week);
  const [notes, setNotes] = useState({
    wins: "",
    blockers: "",
    lessons: "",
    priorities: "",
  });
  useEffect(() => {
    setNotes({
      wins: review?.wins || "",
      blockers: review?.blockers || "",
      lessons: review?.lessons || "",
      priorities: review?.priorities || "",
    });
  }, [week, review?.id, review?.updated_at]);
  const completedTasks = data.tasks.filter(
    (task) =>
      task.status === "done" &&
      inRange(
        localDateTime(task.completed_at, data.settings.timezone),
        week,
        end,
      ),
  );
  const incompleteTasks = data.tasks.filter(
    (task) => isOpenTask(task) && inRange(task.due_date, week, end),
  );
  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      if (review) await update("weekly_reviews", review.id, notes);
      else await create("weekly_reviews", { week_start: week, ...notes });
      toast("Weekly review saved.");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Unable to save review.", "error");
    } finally {
      setSaving(false);
    }
  }
  const tools = enabledTools(data);
  const active = (kind: string) =>
    tools.some((t) => t === kind) ||
    data.work_spaces?.some((p) => p.kind === kind);
  const statItems = [
    {
      label: "Tasks completed",
      value: metrics.done,
      icon: CheckCircle2,
      tone: "accent",
    },
    {
      label: "Tasks incomplete",
      value: metrics.incomplete,
      icon: Target,
      tone: "highlight",
    },
    {
      label: "Paid sales",
      value: metrics.sales,
      icon: CircleDollarSign,
      tone: "gold",
    },
    {
      label: "Revenue",
      value: currency(metrics.revenue),
      icon: BarChart3,
      tone: "gold",
    },
    {
      label: "Prospects researched",
      value: metrics.researched,
      icon: UsersRound,
      tone: "secondary",
    },
    {
      label: "Outreach actions",
      value: metrics.outreach,
      icon: Send,
      tone: "accent",
    },
    {
      label: "Replies received",
      value: metrics.replies,
      icon: MessageCircle,
      tone: "secondary",
    },
    {
      label: "Calls / proposals",
      value: `${metrics.calls} / ${metrics.proposals}`,
      icon: CalendarDays,
      tone: "highlight",
    },
    {
      label: "Projects completed",
      value: metrics.projects,
      icon: Clapperboard,
      tone: "highlight",
    },
    {
      label: "Content published",
      value: metrics.published,
      icon: FileText,
      tone: "accent",
    },
    {
      label: "Sessions",
      value: metrics.sessions,
      icon: Radio,
      tone: "secondary",
    },
  ];
  return (
    <div className="page-wrap">
      <PageHeader title="Weekly Review" />
      <div className="day-toolbar review-toolbar">
        <div className="day-date">
          <span className="day-date-icon">
            <CalendarDays size={18} />
          </span>
          <div>
            <strong>
              {week === weekStart(today) ? "This week" : "Week in review"}
            </strong>
            <span>
              {displayDate(week, { month: "short", day: "numeric" })} –{" "}
              {displayDate(end, {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </span>
          </div>
        </div>
        <div className="day-nav">
          <IconButton
            icon={ChevronLeft}
            label="Previous week"
            onClick={() => setWeek(addDays(week, -7))}
          />
          <button
            onClick={() => setWeek(weekStart(today))}
            className={week === weekStart(today) ? "current" : ""}
          >
            This week
          </button>
          <IconButton
            icon={ChevronRight}
            label="Next week"
            onClick={() => setWeek(addDays(week, 7))}
          />
        </div>
      </div>

      <div className="review-stats">
        {statItems
          .filter(
            (_, i) =>
              i < 2 ||
              active(
                [
                  "",
                  "",
                  "course",
                  "course",
                  "pipeline",
                  "pipeline",
                  "pipeline",
                  "pipeline",
                  "studio",
                  "brand",
                  "chapter",
                ][i],
              ),
          )
          .map((item) => (
            <div className="review-stat" key={item.label}>
              <span className={`metric-icon ${item.tone}`}>
                <item.icon size={16} />
              </span>
              <strong>{item.value}</strong>
              <small>{item.label}</small>
            </div>
          ))}
      </div>
      <div className="review-layout">
        <section className="panel weekly-reflection">
          <SectionHeading title="Reflect on your week" />
          <form onSubmit={save}>
            <label>
              Major achievements
              <textarea
                rows={4}
                value={notes.wins}
                onChange={(event) =>
                  setNotes({ ...notes, wins: event.target.value })
                }
                placeholder="What are you proud of this week?"
              />
            </label>
            <label>
              Bottlenecks and challenges
              <textarea
                rows={4}
                value={notes.blockers}
                onChange={(event) =>
                  setNotes({ ...notes, blockers: event.target.value })
                }
                placeholder="What slowed you down?"
              />
            </label>
            <label>
              Lessons learned
              <textarea
                rows={4}
                value={notes.lessons}
                onChange={(event) =>
                  setNotes({ ...notes, lessons: event.target.value })
                }
                placeholder="What would you do differently?"
              />
            </label>
            <label>
              Next week’s priorities
              <textarea
                rows={4}
                value={notes.priorities}
                onChange={(event) =>
                  setNotes({ ...notes, priorities: event.target.value })
                }
                placeholder="What deserves your attention next?"
              />
            </label>
            <div className="reflection-footer">
              <span />
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? "Saving…" : "Save review"}
              </Button>
            </div>
          </form>
        </section>
        <aside className="module-aside">
          <section className="panel side-panel compact-side">
            <SectionHeading title="Tasks" />
            <div className="review-tasks-heading">
              <span>COMPLETED</span>
              <strong>{completedTasks.length}</strong>
            </div>
            {completedTasks.length ? (
              completedTasks.slice(0, 4).map((task) => (
                <div className="review-task" key={task.id}>
                  <CheckCircle2 size={15} />
                  <span>{task.title}</span>
                </div>
              ))
            ) : (
              <div className="small-empty">
                No completed tasks recorded this week.
              </div>
            )}
            <div className="review-tasks-heading second">
              <span>INCOMPLETE</span>
              <strong>{incompleteTasks.length}</strong>
            </div>
            {incompleteTasks.length ? (
              incompleteTasks.slice(0, 4).map((task) => (
                <div className="review-task pending" key={task.id}>
                  <span className="hollow-dot" />
                  <span>{task.title}</span>
                </div>
              ))
            ) : (
              <div className="small-empty">
                No incomplete tasks due this week.
              </div>
            )}
          </section>
          <section className="panel side-panel compact-side">
            <SectionHeading title="Compared with last week" />
            <div className="side-counter">
              <span>Tasks completed</span>
              <strong>
                {previous.done} → {metrics.done}
              </strong>
            </div>
            <div className="side-counter">
              <span>Tasks incomplete</span>
              <strong>
                {previous.incomplete} → {metrics.incomplete}
              </strong>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
