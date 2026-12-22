import { useEffect } from "react";
import { X } from "lucide-react";
import { useZazaName, useZazaNotice, dismissZazaNotice } from "../lib/zaza";
import { Zaza } from "./Zaza";

export function ZazaToast() {
  const name = useZazaName();
  const notice = useZazaNotice();

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => dismissZazaNotice(notice.id), 9500);
    return () => window.clearTimeout(id);
  }, [notice]);

  if (!notice) return null;

  return (
    <aside
      key={notice.id}
      className={`zaza-toast zaza-toast--${notice.speech.action}`}
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      <div className="zaza-toast__alien">
        <Zaza pose={notice.speech.pose} size={74} title={`${name} says`} />
      </div>
      <div className="zaza-toast__copy">
        <p className="zaza-toast__name">{name}</p>
        <div className="zaza-bubble zaza-bubble--toast">
          <p className="zaza-bubble__text">{notice.speech.text}</p>
        </div>
      </div>
      <button
        type="button"
        className="zaza-toast__close"
        aria-label="Dismiss Zaza's message"
        onClick={() => dismissZazaNotice(notice.id)}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </aside>
  );
}
