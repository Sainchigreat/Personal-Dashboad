import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ChevronRight,
  Folder,
  Plus,
  Settings2,
  GraduationCap,
  Mic2,
  Clapperboard,
  PenLine,
  BriefcaseBusiness,
} from "lucide-react";
import { AppContext, asRecord, useApp } from "../lib/store";
import type { ProjectKind, WorkSpace, Page } from "../types";
import { legacyProjects, projectData } from "../lib/workspace";
import { displayDate } from "../lib/date";
import {
  Button,
  Checkbox,
  IconButton,
  Modal,
  PageHeader,
  Tabs,
} from "../components/UI";
import Goals from "./Goals";
import Speakers from "./Speakers";
import Chapter from "./Chapter";
import Studio from "./Studio";
import Brand from "./Brand";
import Pipeline from "./Pipeline";
import Course from "./Course";

const templates = {
  blank: { label: "Blank project", icon: Folder, view: Tasks },
  course: { label: "Course", icon: GraduationCap, view: Course },
  chapter: { label: "Sessions", icon: Mic2, view: Chapter },
  studio: { label: "Creative Studio", icon: Clapperboard, view: Studio },
  brand: { label: "Personal Brand", icon: PenLine, view: Brand },
  pipeline: {
    label: "Client Pipeline",
    icon: BriefcaseBusiness,
    view: Pipeline,
  },
};
type Entry = Pick<WorkSpace, "title" | "id" | "kind"> & { legacy?: boolean };
const kinds = Object.keys(templates) as ProjectKind[];
const route = () => {
  const [page, ...parts] = location.hash.replace(/^#\/?/, "").split("/");
  return page === "speakers"
    ? ["chapter", "speakers"]
    : page === "work"
      ? parts
      : [page];
};
const legacyTitle = (kind: ProjectKind) =>
  kind === "chapter"
    ? "Next Chapter"
    : kind === "course"
      ? "Course Growth"
      : templates[kind].label;

export default function Work() {
  const { data } = useApp();
  const [[id, tab], setRoute] = useState(route);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    function visit() {
      setRoute(route());
      setEditing(false);
    }
    window.addEventListener("hashchange", visit);
    return () => window.removeEventListener("hashchange", visit);
  }, []);
  const entries: Entry[] = [
    ...(data.work_spaces ?? []),
    ...legacyProjects(data).map((kind) => ({
      kind,
      id: kind,
      title: legacyTitle(kind),
      legacy: true,
    })),
  ];
  const selected =
    entries.find((e) => e.id === id) ??
    (kinds.includes(id as ProjectKind)
      ? {
          id,
          title: legacyTitle(id as ProjectKind),
          kind: id as ProjectKind,
          legacy: true,
        }
      : undefined);
  return (
    <div
      className={"page-wrap work " + (selected ? "project-view" : "planner")}
    >
      {selected ? (
        <>
          <button
            className="plain-action work-back"
            onClick={() => (location.hash = "work")}
          >
            <ArrowLeft size={15} />
            Projects
          </button>
          <PageHeader
            title={selected.title}
            actions={
              selected.legacy ? undefined : (
                <IconButton
                  icon={Settings2}
                  label="Rename project"
                  onClick={() => setEditing(true)}
                />
              )
            }
          />
          <ProjectView key={selected.id} entry={selected} tab={tab} />
        </>
      ) : (
        <>
          <PageHeader
            title="Projects"
            actions={
              <Button
                variant="primary"
                icon={Plus}
                onClick={() => setEditing(true)}
              >
                New project
              </Button>
            }
          />
          <section className="panel plan-list">
            {entries.length ? (
              entries.map((p) => {
                const Icon = templates[p.kind].icon;
                return (
                  <button
                    key={p.id}
                    className="project-link"
                    onClick={() => (location.hash = "work/" + p.id)}
                  >
                    <Icon size={19} />
                    <strong>{p.title}</strong>
                    <ChevronRight size={16} />
                  </button>
                );
              })
            ) : (
              <div className="plan-empty">
                <Folder size={30} strokeWidth={1.5} />
                No projects yet
              </div>
            )}
          </section>
        </>
      )}
      {editing && (
        <ProjectEditor entry={selected} close={() => setEditing(false)} />
      )}
    </div>
  );
}

function ProjectEditor({ entry, close }: { entry?: Entry; close: () => void }) {
  const { create, update } = useApp();
  const [kind, choose] = useState<ProjectKind>(entry?.kind ?? "blank");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const title = String(fields.get("title") ?? "").trim();
    if (!title) return setError("Enter a project name.");
    setBusy(true);
    try {
      if (entry) await update("work_spaces", entry.id, { title });
      else {
        const added = (await create("work_spaces", {
          title,
          kind,
        })) as WorkSpace;
        location.hash = "work/" + added.id;
      }
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save project.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={entry ? "Rename project" : "New project"} onClose={close}>
      <form className="dialog-form" onSubmit={save}>
        <div className="form-grid">
          <label className="field-full">
            Project name
            <input
              name="title"
              required
              autoFocus
              maxLength={240}
              defaultValue={entry?.title}
            />
          </label>
        </div>
        {!entry && (
          <div className="template-list" role="group" aria-label="Project type">
            {kinds.map((k) => {
              const { icon: Icon, label } = templates[k];
              return (
                <button
                  type="button"
                  key={k}
                  aria-pressed={kind === k}
                  onClick={() => choose(k)}
                >
                  <Icon size={18} />
                  {label}
                </button>
              );
            })}
          </div>
        )}
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <div className="modal-footer">
          <span />
          <Button type="submit" variant="primary" disabled={busy}>
            {entry ? "Save" : "Create project"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ProjectView({ entry, tab }: { entry: Entry; tab?: string }) {
  const app = useApp();
  const { kind, id, legacy } = entry;
  const projectId = legacy ? undefined : id;
  const data = projectData(app.data, projectId ?? null);
  const { label, view: View } = templates[kind];
  const tabs = [
    ...(kind === "blank"
      ? []
      : [
          {
            id: "overview",
            label:
              kind === "course"
                ? "Overview"
                : kind === "chapter"
                  ? "Sessions"
                  : "Overview",
          },
        ]),
    ...(kind === "chapter" ? [{ id: "speakers", label: "Speakers" }] : []),
    ...(["chapter", "studio"].includes(kind)
      ? [{ id: "brand", label: "Content" }]
      : []),
    ...(!legacy
      ? [
          { id: "tasks", label: "Tasks" },
          { id: "goals", label: "Goals" },
        ]
      : []),
  ];
  const active = tabs.find((t) => t.id === tab)?.id ?? tabs[0].id;
  const go = (key: string) => {
    location.hash = "work/" + id + "/" + key;
  };
  const setPage = (page: Page) =>
    page === "brand" ? go("brand") : app.setPage(page);
  return (
    <AppContext.Provider
      value={{
        ...app,
        data,
        projectId,
        setPage,
        openForm: (name, record, defaults) =>
          app.openForm(name, record, { ...defaults, work_id: projectId }),
      }}
    >
      {tabs.length > 1 && <Tabs tabs={tabs} selected={active} onChange={go} />}
      <div className="project-body" aria-label={label}>
        {active === "speakers" ? (
          <Speakers projectId={projectId} />
        ) : active === "tasks" ? (
          <Tasks />
        ) : active === "goals" ? (
          <Goals projectId={projectId} />
        ) : active === "brand" ? (
          <Brand />
        ) : (
          <View />
        )}
      </div>
    </AppContext.Provider>
  );
}

function Tasks() {
  const { data, openForm, today, update, toast } = useApp();
  const tasks = data.tasks
    .filter((t) => t.status !== "cancelled" && t.status !== "carried")
    .sort((a, b) => (a.due_date || "9999").localeCompare(b.due_date || "9999"));
  return (
    <>
      <div className="plan-head">
        <h2>Tasks</h2>
        <Button
          icon={Plus}
          variant="primary"
          onClick={() => openForm("task", undefined, { due_date: today })}
        >
          Add task
        </Button>
      </div>
      {tasks.length > 0 && (
        <section className="panel plan-list">
          {tasks.map((task) => (
            <div key={task.id} className="plan-row">
              <Checkbox
                checked={task.status === "done"}
                label={
                  (task.status === "done" ? "Reopen " : "Complete ") +
                  task.title
                }
                onChange={() =>
                  update("tasks", task.id, {
                    status: task.status === "done" ? "todo" : "done",
                  }).catch((e) => toast(e.message, "error"))
                }
              />
              <button
                className="plan-title"
                onClick={() => openForm("task", asRecord(task))}
              >
                <span className={task.status === "done" ? "struck" : ""}>
                  {task.title}
                </span>
              </button>
              <time>{displayDate(task.due_date)}</time>
            </div>
          ))}
        </section>
      )}
    </>
  );
}
