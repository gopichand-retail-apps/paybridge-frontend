import { RefreshCw, WifiOff } from "lucide-react";
import { useContent } from "../content-context";

export function OfflineNotice({ onRetry }: { onRetry: () => void }) {
  const { t } = useContent();
  return (
    <div className="connection-notice" role="status">
      <WifiOff aria-hidden="true" size={17} />
      <span>{t("app.offlineNotice")}</span>
      <button
        className="secondary-button"
        onClick={onRetry}
        type="button"
      >
        <RefreshCw aria-hidden="true" size={15} /> {t("app.tryAgain")}
      </button>
    </div>
  );
}
