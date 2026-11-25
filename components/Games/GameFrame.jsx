"use client";

import Link from "next/link";
import useGameBgm from "./useGameBgm";

export default function GameFrame({ title, description, instructions, bgm, children }) {
  const { enabled, playing, start, toggle } = useGameBgm(bgm);

  return (
    <main className="min-h-svh bg-background px-6 py-24 text-foreground">
      <div className="mx-auto w-full max-w-4xl">
        <Link
          href="/games"
          className="font-mono text-[13px] text-muted underline-offset-4 transition-colors hover:text-accent hover:underline focus-visible:underline"
        >
          ← games
        </Link>
        <header className="mt-10 max-w-2xl">
          <p className="font-mono text-xs text-accent">small experiment</p>
          <h1 className="mt-3 font-serif text-5xl leading-[1.05] text-balance sm:text-7xl">{title}</h1>
          <p className="mt-4 font-serif text-xl leading-snug text-foreground/80 sm:text-2xl">{description}</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-xs text-muted">
            <p>{instructions}</p>
            <button type="button" onClick={toggle} className="cursor-pointer text-foreground underline-offset-4 transition-colors hover:text-accent hover:underline focus-visible:text-accent focus-visible:underline">
              bgm: {enabled && playing ? "on" : "off"}
            </button>
          </div>
        </header>
        <section onPointerDownCapture={start} className="mt-14 border-y border-border-main py-10 sm:py-14">{children}</section>
      </div>
    </main>
  );
}
