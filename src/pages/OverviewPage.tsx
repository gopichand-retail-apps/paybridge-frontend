import {
  Activity,
  ArrowUpRight,
  Banknote,
  BellRing,
  CircleDollarSign,
  Clock3,
  CreditCard,
  ShieldCheck,
  TriangleAlert,
  Webhook,
} from "lucide-react";
import type { PaymentIntent } from "../api";
import { PaymentTable } from "../components/PaymentTable";
import { useContent } from "../content-context";
import { dataString } from "../content-schema";
import { formatMoney } from "../domain/money";
import type { WorkspaceData } from "../workspace";

export function OverviewPage({
  canCreateIntent,
  data,
  onCreateIntent,
  onOpenPayment,
  onShowAll,
}: {
  canCreateIntent: boolean;
  data: WorkspaceData;
  onCreateIntent: () => void;
  onOpenPayment: (payment: PaymentIntent) => void;
  onShowAll: () => void;
}) {
  const { model, t } = useContent();
  const { overview, payments } = data;
  const currency = dataString(model, "currency.code");
  const numberFormat = new Intl.NumberFormat(model.locale);
  const metrics = [
    {
      label: t("metrics.capturedVolume"),
      value: formatMoney(overview.capturedAmountMinor, currency, model.locale),
      note: t("metrics.capturedIntents", {
        count: numberFormat.format(overview.capturedIntentCount),
      }),
      icon: CircleDollarSign,
      accent: "mint",
    },
    {
      label: t("metrics.paymentIntents"),
      value: numberFormat.format(overview.totalIntentCount),
      note: t("metrics.authorized", {
        count: numberFormat.format(overview.authorizedIntentCount),
      }),
      icon: CreditCard,
      accent: "blue",
    },
    {
      label: t("metrics.awaitingAuthorization"),
      value: numberFormat.format(overview.awaitingAuthorizationCount),
      note: t("metrics.declined", {
        count: numberFormat.format(overview.declinedCount),
      }),
      icon: Clock3,
      accent: "amber",
    },
    {
      label: t("metrics.reconciliationMismatches"),
      value: numberFormat.format(overview.reconciliationMismatchCount),
      note: t("metrics.pendingWebhooks", {
        count: numberFormat.format(overview.pendingWebhookCount),
      }),
      icon: TriangleAlert,
      accent: "coral",
    },
  ];
  const flow = [
    {
      key: "state.CREATED",
      value: overview.awaitingAuthorizationCount,
      color: "var(--signal-amber)",
    },
    {
      key: "state.AUTHORIZED",
      value: overview.authorizedIntentCount,
      color: "var(--signal-blue)",
    },
    {
      key: "state.CAPTURED",
      value: overview.capturedIntentCount,
      color: "var(--signal-mint)",
    },
    {
      key: "state.DECLINED",
      value: overview.declinedCount,
      color: "var(--signal-coral)",
    },
  ];

  return (
    <>
      <div className="page-heading-row">
        <div>
          <div className="eyebrow">{t("page.overview.eyebrow")}</div>
          <h1>{t("page.overview.title")}</h1>
          <p>{t("page.overview.description")}</p>
        </div>
        {canCreateIntent && (
          <button
            className="primary-button heading-action"
            onClick={onCreateIntent}
            type="button"
          >
            <CreditCard aria-hidden="true" size={17} />{" "}
            {t("payments.newIntent")}
          </button>
        )}
      </div>

      <section aria-label={t("overview.metricsLabel")} className="metric-grid">
        {metrics.map(({ label, value, note, icon: Icon, accent }) => (
          <article className="metric-panel" key={label}>
            <div className={`metric-icon metric-icon-${accent}`}>
              <Icon aria-hidden="true" size={18} />
            </div>
            <span className="metric-label">{label}</span>
            <strong className="metric-value">{value}</strong>
            <span className="metric-note">{note}</span>
          </article>
        ))}
      </section>

      <div className="overview-grid">
        <section
          aria-labelledby="lifecycle-title"
          className="surface-panel lifecycle-panel"
        >
          <div className="panel-heading">
            <div>
              <span className="eyebrow">{t("overview.stateDistribution")}</span>
              <h2 id="lifecycle-title">{t("overview.lifecycle")}</h2>
            </div>
            <span className="panel-icon">
              <Activity aria-hidden="true" size={17} />
            </span>
          </div>
          <div
            aria-label={t("overview.intentsByState")}
            className="lifecycle-track"
          >
            {flow.map((item) => (
              <span
                key={item.key}
                style={{ backgroundColor: item.color, flexGrow: item.value }}
                title={`${t(item.key)}: ${numberFormat.format(item.value)}`}
              />
            ))}
            {overview.totalIntentCount === 0 && (
              <span className="lifecycle-empty" />
            )}
          </div>
          <div className="lifecycle-legend">
            {flow.map((item) => (
              <div className="lifecycle-key" key={item.key}>
                <span style={{ backgroundColor: item.color }} />
                <span>{t(item.key)}</span>
                <strong>{numberFormat.format(item.value)}</strong>
              </div>
            ))}
          </div>
          <div className="lifecycle-footnote">
            <span>
              <ShieldCheck aria-hidden="true" size={15} />{" "}
              {t("overview.countsScoped")}
            </span>
            <span>
              {t("overview.total", {
                count: numberFormat.format(overview.totalIntentCount),
              })}
            </span>
          </div>
        </section>

        <section
          aria-labelledby="ops-status-title"
          className="surface-panel ops-status-panel"
        >
          <div className="panel-heading">
            <div>
              <span className="eyebrow">{t("overview.operationsSignals")}</span>
              <h2 id="ops-status-title">{t("overview.needsAttention")}</h2>
            </div>
            <span className="panel-icon">
              <BellRing aria-hidden="true" size={17} />
            </span>
          </div>
          <div className="attention-row">
            <span className="attention-icon attention-webhook">
              <Webhook aria-hidden="true" size={17} />
            </span>
            <span>
              <strong>{t("overview.pendingWebhooks")}</strong>
              <small>{t("overview.webhooksWaiting")}</small>
            </span>
            <b>{overview.pendingWebhookCount}</b>
          </div>
          <div className="attention-row">
            <span className="attention-icon attention-recon">
              <TriangleAlert aria-hidden="true" size={17} />
            </span>
            <span>
              <strong>{t("overview.reconciliationMismatches")}</strong>
              <small>{t("overview.operatorReview")}</small>
            </span>
            <b>{overview.reconciliationMismatchCount}</b>
          </div>
          <div className="attention-row">
            <span className="attention-icon attention-decline">
              <Banknote aria-hidden="true" size={17} />
            </span>
            <span>
              <strong>{t("overview.declinedSimulations")}</strong>
              <small>{t("overview.expectedOutcomes")}</small>
            </span>
            <b>{overview.declinedCount}</b>
          </div>
          <p className="panel-safety-note">{t("overview.declineNote")}</p>
        </section>
      </div>

      <section
        aria-labelledby="recent-payments-title"
        className="surface-panel recent-panel"
      >
        <div className="panel-heading recent-heading">
          <div>
            <span className="eyebrow">{t("overview.latestActivity")}</span>
            <h2 id="recent-payments-title">{t("overview.recentPayments")}</h2>
          </div>
          <button className="text-button" onClick={onShowAll} type="button">
            {t("overview.viewAll")}{" "}
            <ArrowUpRight aria-hidden="true" size={16} />
          </button>
        </div>
        <PaymentTable
          payments={payments.slice(0, 5)}
          onSelect={onOpenPayment}
        />
      </section>
    </>
  );
}
