import { CreditCard, Search } from "lucide-react";
import type { PaymentIntent, PaymentStatus } from "../api";
import { PaymentTable } from "../components/PaymentTable";
import { useContent } from "../content-context";

export function PaymentsPage({
  canCreateIntent,
  payments,
  search,
  statusFilter,
  onCreateIntent,
  onOpenPayment,
  onSearchChange,
  onStatusChange,
}: {
  canCreateIntent: boolean;
  payments: PaymentIntent[];
  search: string;
  statusFilter: PaymentStatus | "ALL";
  onCreateIntent: () => void;
  onOpenPayment: (payment: PaymentIntent) => void;
  onSearchChange: (value: string) => void;
  onStatusChange: (value: PaymentStatus | "ALL") => void;
}) {
  const { model, t } = useContent();
  const numberFormat = new Intl.NumberFormat(model.locale);
  return (
    <>
      <div className="page-heading-row">
        <div>
          <div className="eyebrow">{t("page.payments.eyebrow")}</div>
          <h1>{t("page.payments.title")}</h1>
          <p>{t("page.payments.description")}</p>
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
      <section
        aria-label={t("payments.filterLabel")}
        className="surface-panel filter-panel"
      >
        <label className="search-control">
          <Search aria-hidden="true" size={17} />
          <span className="sr-only">{t("payments.searchLabel")}</span>
          <input
            autoComplete="off"
            maxLength={80}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={t("payments.searchPlaceholder")}
            value={search}
          />
        </label>
        <label className="status-filter">
          <span>{t("payments.status")}</span>
          <select
            onChange={(event) =>
              onStatusChange(event.target.value as PaymentStatus | "ALL")
            }
            value={statusFilter}
          >
            <option value="ALL">{t("payments.allStatuses")}</option>
            <option value="CREATED">{t("status.CREATED")}</option>
            <option value="AUTHORIZED">{t("status.AUTHORIZED")}</option>
            <option value="CAPTURED">{t("status.CAPTURED")}</option>
            <option value="PARTIALLY_REFUNDED">
              {t("status.PARTIALLY_REFUNDED")}
            </option>
            <option value="REFUNDED">{t("status.REFUNDED")}</option>
            <option value="VOIDED">{t("status.VOIDED")}</option>
            <option value="DECLINED">{t("status.DECLINED")}</option>
          </select>
        </label>
        <span className="filter-result-count">
          {t("payments.shown", { count: numberFormat.format(payments.length) })}
        </span>
      </section>
      <section
        aria-label={t("payments.tableLabel")}
        className="surface-panel table-panel"
      >
        <PaymentTable payments={payments} onSelect={onOpenPayment} />
      </section>
    </>
  );
}
