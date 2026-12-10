import { useSyncExternalStore } from "react";
import { LoaderCircle } from "lucide-react";
import { getPendingRequestCount, subscribeToRequests } from "../api/idealoopApi";
import "./RequestActivity.css";

export default function RequestActivity() {
  const pending = useSyncExternalStore(subscribeToRequests, getPendingRequestCount);
  return (
    <div className="request-activity-region" role="status">
      {pending > 0 && (
        <span className="request-activity">
          <LoaderCircle size={18} aria-hidden="true" />
          Working on your request…
        </span>
      )}
    </div>
  );
}
