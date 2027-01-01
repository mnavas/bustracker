"use client";

/* Small form helpers: a submit button that shows progress and then "Saved",
   and a print button. Server actions keep working without JavaScript. */

import { useTx } from "@/components/lang";
import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Icon, type IconName } from "@/components/brand";

export function SubmitButton({
  children,
  pending: pendingText,
  done: doneText,
  icon,
  ghost = false,
  className = "",
}: {
  children: React.ReactNode;
  pending?: string;
  done?: string;
  icon?: IconName;
  ghost?: boolean;
  className?: string;
}) {
  const tx = useTx();
  const pendingLabel = pendingText ?? tx("Guardando…", "Saving…"), done = doneText ?? tx("Guardado", "Saved");
  const { pending } = useFormStatus();
  const [saved, setSaved] = useState(false);
  const was = useRef(false);

  useEffect(() => {
    if (was.current && !pending) {
      setSaved(true);
      const t = setTimeout(() => setSaved(false), 2200);
      return () => clearTimeout(t);
    }
    was.current = pending;
  }, [pending]);

  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 12 }}>
      <button type="submit" className={`${ghost ? "bt-btn-ghost" : "bt-btn"} ${className}`} disabled={pending}>
        {icon && <Icon name={icon} size={16} />}
        {pending ? pendingLabel : children}
      </button>
      {saved && done && (
        <span className="bt-saved" role="status">
          <Icon name="check" size={15} stroke={2.4} /> {done}
        </span>
      )}
    </span>
  );
}

export function PrintButton({ label }: { label?: string }) {
  const tx = useTx();
  return (
    <button type="button" className="bt-btn-ghost bt-no-print" onClick={() => window.print()}>
      <Icon name="print" size={16} /> {label ?? tx("Imprimir", "Print")}
    </button>
  );
}
