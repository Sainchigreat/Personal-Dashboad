import type { Data, Page, ProjectKind } from "../types";

type Preferences = { tools?: Page[]; workingDays?: string };
export function preferences(data: Data): Preferences {
  try {
    const parsed = JSON.parse(data.settings.onboarding_profile || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}
export function projectData(data: Data, id: string | null): Data {
  const belongs = (record: { work_id?: string | null }) =>
    (record.work_id ?? null) === id;
  const inSpace = (record: { workspace_id: string }) =>
    id
      ? record.workspace_id === id
      : !data.work_spaces?.some((space) => space.id === record.workspace_id);
  return {
    ...data,
    products: data.products.filter(belongs),
    sales: data.sales.filter(belongs),
    leads: data.leads.filter(belongs),
    campaigns: data.campaigns.filter(belongs),
    promotions: data.promotions.filter(belongs),
    prospects: data.prospects.filter(belongs),
    interactions: data.interactions.filter(belongs),
    jobs: data.jobs.filter(belongs),
    projects: data.projects.filter(belongs),
    chapter_sessions: data.chapter_sessions.filter(belongs),
    content_items: data.content_items.filter(belongs),
    tasks: data.tasks.filter(belongs),
    speakers: data.speakers.filter(inSpace),
    monthly_goals: data.monthly_goals.filter(inSpace),
    weekly_goals: data.weekly_goals.filter(inSpace),
  };
}
export function legacyProjects(data: Data): ProjectKind[] {
  const d = projectData(data, null);
  const tools = preferences(data).tools ?? [];
  const present: ProjectKind[] = [];
  if (
    tools.includes("course") ||
    d.products.length ||
    d.sales.length ||
    d.leads.length ||
    d.campaigns.length ||
    d.promotions.length
  )
    present.push("course");
  if (
    tools.includes("chapter") ||
    tools.includes("speakers") ||
    d.chapter_sessions.length ||
    d.speakers.length
  )
    present.push("chapter");
  if (tools.includes("studio") || d.projects.length) present.push("studio");
  if (tools.includes("brand") || d.content_items.length) present.push("brand");
  if (
    tools.includes("pipeline") ||
    d.prospects.length ||
    d.interactions.length ||
    d.jobs.length
  )
    present.push("pipeline");
  return present;
}
export function enabledTools(data: Data): Page[] {
  const saved = preferences(data).tools;
  const legacy = legacyProjects(data);
  return [
    ...new Set<Page>([
      ...(Array.isArray(saved)
        ? saved
        : legacy.length
          ? ["command" as const]
          : []),
      ...legacy.filter(
        (p): p is Exclude<ProjectKind, "blank"> => p !== "blank",
      ),
    ]),
  ];
}
