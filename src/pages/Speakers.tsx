import { useMemo, useState, type FormEvent } from "react";
import { useApp } from "../lib/store";
import { Button, EmptyState, SectionHeading } from "../components/UI";
import { Mic2, Plus, Trash2, CalendarDays } from "lucide-react";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "invited", label: "Invited" },
  { value: "awaiting_response", label: "Awaiting response" },
  { value: "confirmed", label: "Confirmed" },
  { value: "declined", label: "Declined" },
  { value: "completed", label: "Completed" },
] as const;

const STATUS = [
  "not_invited",
  "invited",
  "awaiting_response",
  "confirmed",
  "declined",
  "completed",
] as const;

export default function Speakers({ projectId }: { projectId?: string }) {
  const { data, create, update, remove, toast, today } = useApp();
  const [filter, setFilter] = useState<string>("all");
  const [selected, setSelected] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const speakers = useMemo(
    () =>
      data.speakers.filter(
        (speaker) =>
          (!projectId || speaker.workspace_id === projectId) &&
          (filter === "all" || speaker.invitation_status === filter),
      ),
    [data.speakers, filter, projectId],
  );
  const active =
    speakers.find((speaker) => speaker.id === selected) || speakers[0];
  const followups = useMemo(
    () =>
      data.speaker_followups
        .filter((item) => item.speaker_id === active?.id)
        .sort((a, b) => b.occurred_date.localeCompare(a.occurred_date)),
    [data.speaker_followups, active?.id],
  );

  async function run(action: () => Promise<unknown>, ok: string) {
    setBusy(true);
    try {
      await action();
      toast(ok);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Unable to save.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function addSpeaker(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    await run(async () => {
      const created = (await create("speakers", {
        name: trimmed,
        workspace_id: projectId ?? "personal",
        invitation_status: "not_invited",
        confirmation_status: "pending",
      })) as { id: string };
      setFilter("all");
      setSelected(created.id);
      setName("");
    }, "Speaker added.");
  }

  return (
    <div className="page-wrap">
      <div className="speaker-toolbar">
        {data.speakers.length > 0 && (
          <select
            aria-label="Invitation status filter"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setSelected(null);
            }}
          >
            {FILTERS.map((i) => (
              <option key={i.value} value={i.value}>
                {i.value === "all" ? "All speakers" : i.label}
              </option>
            ))}
          </select>
        )}
        <form onSubmit={addSpeaker} className="goal-create speaker-add">
          <input
            aria-label="New speaker name"
            placeholder="Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button type="submit" variant="primary" icon={Plus} disabled={busy}>
            Add speaker
          </Button>
        </form>
      </div>

      {speakers.length === 0 ? (
        <EmptyState icon={Mic2} title="No speakers" />
      ) : (
        <div className="speaker-layout">
          <div className="panel speaker-list">
            <SectionHeading title="Speakers" />
            {speakers.map((speaker) => (
              <button
                key={speaker.id}
                className={`speaker-row ${active?.id === speaker.id ? "active" : ""}`}
                onClick={() => setSelected(speaker.id)}
              >
                <span>
                  <strong>{speaker.name}</strong>
                  {speaker.topic && <small>{speaker.topic}</small>}
                </span>
                <span className="speaker-status">
                  {speaker.invitation_status.replaceAll("_", " ")}
                </span>
              </button>
            ))}
          </div>

          {active && (
            <div className="panel speaker-detail">
              <div className="goal-card-head">
                <div>
                  <strong>{active.name}</strong>
                </div>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Remove speaker"
                  disabled={busy}
                  onClick={() =>
                    window.confirm("Remove this speaker and follow-ups?") &&
                    run(async () => {
                      await remove("speakers", active.id);
                      setSelected(null);
                    }, "Speaker removed.")
                  }
                >
                  <Trash2 size={16} />
                </button>
              </div>

              <form
                className="goal-edit"
                key={active.id}
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget);
                  run(
                    () =>
                      update("speakers", active.id, {
                        name: String(form.get("name") || active.name),
                        email: String(form.get("email") || ""),
                        phone: String(form.get("phone") || ""),
                        organisation: String(form.get("organisation") || ""),
                        topic: String(form.get("topic") || ""),
                        biography: String(form.get("biography") || ""),
                        session_id:
                          String(form.get("session_id") || "") || null,
                        invitation_status: String(
                          form.get("invitation_status") ||
                            active.invitation_status,
                        ),
                        confirmation_status: String(
                          form.get("confirmation_status") ||
                            active.confirmation_status,
                        ),
                        agreed_date:
                          String(form.get("agreed_date") || "") || null,
                        alternative_dates: String(
                          form.get("alternative_dates") || "",
                        ),
                        reminder_dates: String(
                          form.get("reminder_dates") || "",
                        ),
                        reminder_status: String(
                          form.get("reminder_status") || "not_sent",
                        ),
                        asset_requirements: String(
                          form.get("asset_requirements") || "",
                        ),
                        asset_approval_status: String(
                          form.get("asset_approval_status") || "pending",
                        ),
                        bio_photo_received: form.get("bio_photo_received")
                          ? 1
                          : 0,
                        flyer_approved: form.get("flyer_approved") ? 1 : 0,
                        notes: String(form.get("notes") || ""),
                      }),
                    "Speaker saved.",
                  );
                }}
              >
                <div className="goal-grid">
                  <label>
                    Name
                    <input name="name" defaultValue={active.name} />
                  </label>
                  <label>
                    Topic
                    <input name="topic" defaultValue={active.topic} />
                  </label>
                  {data.chapter_sessions.length > 0 && (
                    <label>
                      Linked session
                      <select
                        name="session_id"
                        defaultValue={active.session_id || ""}
                      >
                        <option value="">No session</option>
                        {data.chapter_sessions.map((session) => (
                          <option key={session.id} value={session.id}>
                            {session.title} · {session.session_date}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
                <div className="goal-grid">
                  <label>
                    Invitation status
                    <select
                      name="invitation_status"
                      defaultValue={active.invitation_status}
                    >
                      {STATUS.map((status) => (
                        <option key={status} value={status}>
                          {status.replaceAll("_", " ")}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Confirmation
                    <select
                      name="confirmation_status"
                      defaultValue={active.confirmation_status}
                    >
                      <option value="pending">pending</option>
                      <option value="confirmed">confirmed</option>
                      <option value="declined">declined</option>
                    </select>
                  </label>
                  <label>
                    Agreed date
                    <input
                      name="agreed_date"
                      type="date"
                      defaultValue={active.agreed_date || ""}
                    />
                  </label>
                </div>
                <details className="plan-details">
                  <summary>Contact and biography</summary>
                  <div className="goal-grid">
                    <label>
                      Email
                      <input
                        name="email"
                        type="email"
                        defaultValue={active.email}
                      />
                    </label>
                    <label>
                      Phone
                      <input name="phone" defaultValue={active.phone} />
                    </label>

                    <label>
                      Organisation
                      <input
                        name="organisation"
                        defaultValue={active.organisation}
                      />
                    </label>
                  </div>
                  <label>
                    Biography
                    <textarea
                      name="biography"
                      rows={3}
                      defaultValue={active.biography}
                    />
                  </label>
                </details>
                <details className="plan-details">
                  <summary>Reminders and assets</summary>
                  <div className="goal-grid">
                    <label>
                      Alternative dates
                      <input
                        name="alternative_dates"
                        defaultValue={active.alternative_dates}
                      />
                    </label>
                    <label>
                      Reminder dates
                      <input
                        name="reminder_dates"
                        defaultValue={active.reminder_dates}
                      />
                    </label>
                    <label>
                      Reminder status
                      <select
                        name="reminder_status"
                        defaultValue={active.reminder_status}
                      >
                        <option value="not_sent">not sent</option>
                        <option value="scheduled">scheduled</option>
                        <option value="sent">sent</option>
                        <option value="acknowledged">acknowledged</option>
                      </select>
                    </label>
                  </div>
                  <div className="goal-grid">
                    <label>
                      Asset requirements
                      <input
                        name="asset_requirements"
                        defaultValue={active.asset_requirements}
                      />
                    </label>
                    <label>
                      Creative asset approval
                      <select
                        name="asset_approval_status"
                        defaultValue={active.asset_approval_status}
                      >
                        <option value="pending">pending</option>
                        <option value="in_review">in review</option>
                        <option value="approved">approved</option>
                        <option value="changes_requested">
                          changes requested
                        </option>
                      </select>
                    </label>
                  </div>
                  <div className="speaker-checks">
                    <label className="onboarding-check">
                      <input
                        type="checkbox"
                        name="bio_photo_received"
                        defaultChecked={Boolean(active.bio_photo_received)}
                      />
                      Bio / photo received
                    </label>
                    <label className="onboarding-check">
                      <input
                        type="checkbox"
                        name="flyer_approved"
                        defaultChecked={Boolean(active.flyer_approved)}
                      />
                      Flyer approved
                    </label>
                  </div>
                  <label>
                    Notes
                    <textarea
                      name="notes"
                      rows={2}
                      defaultValue={active.notes}
                    />
                  </label>
                </details>
                <Button type="submit" variant="secondary" disabled={busy}>
                  Save speaker
                </Button>
              </form>

              <div className="speaker-followups">
                <SectionHeading
                  title={`Follow-up history (${followups.length})`}
                />
                {followups.map((item) => (
                  <div key={item.id} className="speaker-followup">
                    <CalendarDays size={14} />
                    <span>
                      <strong>{item.occurred_date}</strong>
                      <small>
                        {item.channel ? `${item.channel} · ` : ""}
                        {item.summary}
                      </small>
                    </span>
                  </div>
                ))}
                {followups.length === 0 && (
                  <p className="muted">No follow-ups</p>
                )}
                <form
                  className="goal-create"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const target = event.currentTarget;
                    const form = new FormData(target);
                    const summary = String(form.get("summary") || "").trim();
                    if (!summary) return;
                    run(async () => {
                      await create("speaker_followups", {
                        speaker_id: active.id,
                        occurred_date: String(
                          form.get("occurred_date") || today,
                        ),
                        channel: String(form.get("channel") || ""),
                        summary,
                      });
                      target.reset();
                    }, "Follow-up recorded.");
                  }}
                >
                  <input
                    name="occurred_date"
                    type="date"
                    defaultValue={today}
                    aria-label="Follow-up date"
                  />
                  <input
                    name="channel"
                    placeholder="Channel (email, call…)"
                    aria-label="Channel"
                  />
                  <input
                    name="summary"
                    placeholder="What happened?"
                    aria-label="Follow-up summary"
                  />
                  <Button
                    type="submit"
                    variant="secondary"
                    icon={Plus}
                    disabled={busy}
                  >
                    Log
                  </Button>
                </form>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
