"use client";

import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

const order = ["system", "dark", "light"];

export default function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const current = mounted ? theme : "system";
  const next = order[(order.indexOf(current) + 1) % order.length];

  return (
    <button
      onClick={() => setTheme(next)}
      aria-label={`Theme: ${current}. Switch to ${next}.`}
      className={`fixed right-4 top-4 z-50 cursor-pointer whitespace-nowrap border border-border-main bg-background px-2.5 py-1.5 font-mono text-xs text-muted shadow-sm transition-colors hover:border-accent hover:text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:right-6 sm:top-6 ${mounted ? "" : "invisible"
        }`}
    >
      {current}
    </button>
  );
}