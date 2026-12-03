import Link from "next/link";
import { experiments } from "./experiments";

export const metadata = {
  title: "Experiments · Nihal K",
  description: "A collection of small experiments with HTML canvas, color, and motion.",
  alternates: { canonical: "https://www.nihalu.com/experiments" },
};

export default function ExperimentsPage() {
  return (
    <main className="min-h-svh bg-background px-6 py-24 text-foreground">
      <div className="mx-auto w-full max-w-4xl">
        <Link
          href="/"
          className="font-mono text-[13px] text-muted underline-offset-4 transition-colors hover:text-accent hover:underline focus-visible:underline"
        >
          ← home
        </Link>

        <header className="mt-10 max-w-2xl">
          <p className="font-mono text-xs text-accent">a small detour</p>
          <h1 className="mt-3 font-serif text-6xl leading-[1.05] text-balance sm:text-7xl">Fun Stuffs</h1>
          <p className="mt-4 font-serif text-xl leading-snug text-foreground/80 sm:text-2xl">
            Small experiments in pixels, color, and motion. Best explored with a little curiosity.
          </p>
        </header>

        <ul className="mt-16 border-t border-border-main">
          {experiments.map((experiment) => (
            <li
              key={experiment.slug}
              className="grid grid-cols-[2.5rem_1fr] gap-x-4 border-b border-border-main py-8 sm:grid-cols-[4rem_1fr] sm:gap-x-6"
            >
              <p className="pt-1 font-mono text-xs text-subtle">{experiment.number}</p>
              <div>
                <h2 className="font-serif text-3xl leading-tight sm:text-4xl">
                  <Link
                    href={`/experiments/${experiment.slug}`}
                    className="underline-offset-4 transition-colors hover:text-accent hover:underline focus-visible:text-accent focus-visible:underline"
                  >
                    {experiment.title} <span className="text-accent">↗</span>
                  </Link>
                </h2>
                {experiment.aiGenerated && (
                  <p className="mt-2 font-mono text-[11px] text-accent">AI-generated</p>
                )}
                <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted sm:text-base">
                  {experiment.description}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
