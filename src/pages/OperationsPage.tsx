import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useContent } from "../content-context";

export function OperationsPage({
  eyebrowKey,
  titleKey,
  descriptionKey,
  icon: Icon,
  children,
}: {
  eyebrowKey: string;
  titleKey: string;
  descriptionKey: string;
  icon: LucideIcon;
  children: ReactNode;
}) {
  const { t } = useContent();
  const title = t(titleKey);
  return (
    <>
      <div className="page-heading-row">
        <div>
          <div className="eyebrow">{t(eyebrowKey)}</div>
          <h1>{title}</h1>
          <p>{t(descriptionKey)}</p>
        </div>
        <span className="heading-illustration">
          <Icon aria-hidden="true" size={22} />
        </span>
      </div>
      <section
        aria-label={title}
        className="surface-panel table-panel operations-table-panel"
      >
        {children}
      </section>
    </>
  );
}
