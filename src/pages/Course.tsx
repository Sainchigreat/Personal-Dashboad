import { useState } from "react";
import {
  ArrowRight,
  BadgeDollarSign,
  CalendarClock,
  CircleDollarSign,
  MessageCircle,
  Megaphone,
  Plus,
  Target,
  TrendingUp,
} from "lucide-react";
import { asRecord, useApp } from "../lib/store";
import { displayDate } from "../lib/date";
import { currency, cycleMetrics, percentage } from "../lib/metrics";
import {
  Button,
  EmptyState,
  MetricCard,
  PageHeader,
  Pill,
  Progress,
  SectionHeading,
  Status,
  Tabs,
} from "../components/UI";

export default function Course() {
  const { data, projectId, cycle, today, openForm } = useApp();
  const [tab, setTab] = useState("sales");
  const metrics = cycleMetrics(data, cycle, today);
  const sales = data.sales
    .filter((item) => item.cycle_id === cycle.id)
    .sort((a, b) => b.sale_date.localeCompare(a.sale_date));
  const leads = data.leads.filter((item) => item.cycle_id === cycle.id);
  const campaigns = data.campaigns.filter((item) => item.cycle_id === cycle.id);
  const promotions = data.promotions
    .filter(
      (item) =>
        item.cycle_id === cycle.id ||
        (!item.cycle_id && item.promotion_date.startsWith(cycle.month)),
    )
    .sort((a, b) => b.promotion_date.localeCompare(a.promotion_date));
  const promotedToday = data.promotions.some(
    (item) => item.promotion_date === today && item.channel === "WhatsApp",
  );
  const primaryProduct =
    data.products.find((item) => item.active) || data.products[0];
  const converted = leads.filter((item) => item.status === "Converted").length;
  return (
    <div className="page-wrap">
      <PageHeader
        title={projectId ? "Course" : "Course Growth"}
        actions={
          <>
            <Button icon={Plus} onClick={() => openForm("lead")}>
              Add enquiry
            </Button>
            <Button
              variant="primary"
              icon={Plus}
              onClick={() => openForm("sale")}
            >
              Log a sale
            </Button>
          </>
        }
      />
      <div className="plan-head">
        <h2>{primaryProduct?.name}</h2>
        <Button
          onClick={() =>
            openForm(
              "product",
              primaryProduct ? asRecord(primaryProduct) : undefined,
            )
          }
        >
          {primaryProduct ? "Manage product" : "Add product"}
        </Button>
      </div>
      <div className="metrics-grid module-metrics">
        <MetricCard
          icon={CircleDollarSign}
          label="Paid sales"
          value={
            <>
              {metrics.sales}
              {!projectId && cycle.sales_target > 0 && (
                <span> / {cycle.sales_target}</span>
              )}
            </>
          }
          progress={
            !projectId && cycle.sales_target
              ? percentage(metrics.sales, cycle.sales_target)
              : undefined
          }
          iconTone="accent"
        />
        <MetricCard
          icon={TrendingUp}
          label="Realised revenue"
          value={currency(metrics.revenue)}
          progress={
            !projectId && cycle.revenue_target
              ? percentage(metrics.revenue, cycle.revenue_target)
              : undefined
          }
          iconTone="gold"
        />
        <MetricCard
          icon={MessageCircle}
          label="Enquiries"
          value={leads.length}
          iconTone="secondary"
        />
        <MetricCard
          icon={Target}
          label="Lead conversion"
          value={
            leads.length
              ? `${Math.round((converted / leads.length) * 100)}%`
              : "—"
          }

          iconTone="highlight"
        />
      </div>
      <div className="module-layout">
        <section className="panel record-panel">
          <div className="record-panel-top">
            <SectionHeading title="Growth activity" />
            <Tabs
              selected={tab}
              onChange={setTab}
              tabs={[
                { id: "sales", label: "Sales", count: sales.length },
                { id: "leads", label: "Enquiries", count: leads.length },
                {
                  id: "campaigns",
                  label: "Campaigns",
                  count: campaigns.length,
                },
                {
                  id: "promotions",
                  label: "Promotions",
                  count: promotions.length,
                },
              ]}
            />
          </div>
          {tab === "sales" &&
            (sales.length ? (
              <div className="record-list">
                {sales.map((sale) => (
                  <button
                    className="record-row"
                    key={sale.id}
                    onClick={() => openForm("sale", asRecord(sale))}
                  >
                    <span className="record-icon accent">
                      <BadgeDollarSign size={17} />
                    </span>
                    <span className="record-main">
                      <strong>{sale.buyer || "Unnamed customer"}</strong>
                      <small>
                        {data.products.find(
                          (item) => item.id === sale.product_id,
                        )?.name || "Product"}{" "}
                        · {sale.source} · {displayDate(sale.sale_date)}
                      </small>
                    </span>
                    <span className="record-meta">
                      <strong>{currency(sale.amount)}</strong>
                      <Status value={sale.status} />
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={CircleDollarSign}
                title="No sales recorded yet"
                action={
                  <Button
                    variant="ghost"
                    icon={Plus}
                    onClick={() => openForm("sale")}
                  >
                    Log your first sale
                  </Button>
                }
              />
            ))}
          {tab === "leads" &&
            (leads.length ? (
              <div className="record-list">
                {leads.map((lead) => (
                  <button
                    className="record-row"
                    key={lead.id}
                    onClick={() => openForm("lead", asRecord(lead))}
                  >
                    <span className="record-icon secondary">
                      <MessageCircle size={17} />
                    </span>
                    <span className="record-main">
                      <strong>{lead.name}</strong>
                      <small>
                        {lead.source}
                        {lead.follow_up_date
                          ? ` · Follow up ${displayDate(lead.follow_up_date)}`
                          : " · No follow-up date"}
                      </small>
                    </span>
                    <Status value={lead.status} />
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={MessageCircle}
                title="No enquiries yet"
                action={
                  <Button
                    variant="ghost"
                    icon={Plus}
                    onClick={() => openForm("lead")}
                  >
                    Add an enquiry
                  </Button>
                }
              />
            ))}
          {tab === "campaigns" &&
            (campaigns.length ? (
              <div className="record-list">
                {campaigns.map((item) => (
                  <button
                    className="record-row"
                    key={item.id}
                    onClick={() => openForm("campaign", asRecord(item))}
                  >
                    <span className="record-icon highlight">
                      <Megaphone size={17} />
                    </span>
                    <span className="record-main">
                      <strong>{item.name}</strong>
                      <small>
                        {item.channel}{" "}
                        {item.start_date && `· ${displayDate(item.start_date)}`}
                      </small>
                    </span>
                    <Status value={item.status} />
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={Megaphone}
                title="Make room for a campaign"
                action={
                  <Button
                    variant="ghost"
                    icon={Plus}
                    onClick={() => openForm("campaign")}
                  >
                    Add campaign
                  </Button>
                }
              />
            ))}
          {tab === "promotions" &&
            (promotions.length ? (
              <div className="record-list">
                {promotions.map((item) => (
                  <button
                    className="record-row"
                    key={item.id}
                    onClick={() => openForm("promotion", asRecord(item))}
                  >
                    <span className="record-icon gold">
                      <Megaphone size={17} />
                    </span>
                    <span className="record-main">
                      <strong>{item.channel} promotion</strong>
                      <small>
                        {item.notes || "Promotion recorded"} ·{" "}
                        {displayDate(item.promotion_date)}
                      </small>
                    </span>
                    <Pill tone="gold" dot>
                      Shared
                    </Pill>
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={Megaphone}
                title="No promotions logged"
                action={
                  <Button
                    variant="ghost"
                    icon={Plus}
                    onClick={() => openForm("promotion")}
                  >
                    Log promotion
                  </Button>
                }
              />
            ))}
        </section>
        <aside className="module-aside">
          <section className="panel side-panel">
            <h2>WhatsApp promotion</h2>
            <div className="rhythm-status">
              <span className={`rhythm-dot ${promotedToday ? "done" : ""}`} />
              <span>
                <strong>
                  {promotedToday ? "Logged for today" : "Not logged today"}
                </strong>
                <small>
                  {displayDate(today, {
                    weekday: "long",
                    month: "short",
                    day: "numeric",
                  })}
                </small>
              </span>
            </div>
            <Button
              className="wide"
              icon={Plus}
              onClick={() => openForm("promotion")}
            >
              {promotedToday ? "Log another promotion" : "Log a promotion"}
            </Button>
          </section>
          {!projectId && (
            <section className="panel side-panel compact-side">
              <SectionHeading
                title="The monthly target"
                action={<Target size={17} className="muted-icon" />}
              />
              <div className="side-target">
                <span>Paid sales</span>
                <strong>
                  {metrics.sales} / {cycle.sales_target}
                </strong>
              </div>
              <Progress value={percentage(metrics.sales, cycle.sales_target)} />
              <div className="side-target">
                <span>Revenue</span>
                <strong>
                  {currency(metrics.revenue)} / {currency(cycle.revenue_target)}
                </strong>
              </div>
              <Progress
                value={percentage(metrics.revenue, cycle.revenue_target)}
                color="gold"
              />
              <button
                className="side-link"
                onClick={() => openForm("cycle", asRecord(cycle))}
              >
                Edit cycle targets <ArrowRight size={14} />
              </button>
            </section>
          )}
          <section className="side-note">
            <CalendarClock size={17} />
            <span>
              <strong>Follow-ups</strong>
              <small>
                {
                  leads.filter(
                    (item) =>
                      item.follow_up_date &&
                      item.follow_up_date <= today &&
                      !["Converted", "Not interested"].includes(item.status),
                  ).length
                }{" "}
                enquiries need attention today or earlier.
              </small>
            </span>
            <button onClick={() => setTab("leads")} aria-label="View enquiries">
              <ArrowRight size={15} />
            </button>
          </section>
        </aside>
      </div>
    </div>
  );
}
