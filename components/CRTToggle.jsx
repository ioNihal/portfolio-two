"use client";

import { useCRT } from "./CRTProvider";

export default function CRTToggle() {
  const { enabled, toggle } = useCRT();

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={enabled}
      title="Toggle CRT effect (C)"
      className="text-subtle transition-colors hover:text-accent focus-visible:underline"
    >
      crt: {enabled ? "on" : "off"} <span className="text-xs">[c]</span>
    </button>
  );
}
