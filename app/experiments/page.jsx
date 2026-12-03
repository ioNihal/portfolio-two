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
        <Link href="/" className="font-mono text-[13px] text-muted underline-offset-4 transition-colors hover:text-accent hover:underline focus-visible:underline">← home</Link>
        <header className="mt-10 max-w-2xl">
          <h1 className="mt-3 font-serif text-6xl leading-[1.05] text-balance sm:text-7xl">Fun Stuffs</h1>
          <p className="mt-4 font-serif text-xl leading-snug text-foreground/80 sm:text-2xl">Small experiments in pixels, color, and motion. Best explored with a little curiosity.</p>
        </header>

        <ul className="mt-20 divide-y divide-border-main">
          {experiments.map((experiment) => (
            <li key={experiment.slug} className="py-9 first:pt-0 sm:grid sm:grid-cols-[3rem_1fr] sm:gap-8">
                <p className="mb-3 font-mono text-xs text-subtle sm:mb-0 sm:pt-2">{experiment.number}</p>
                <div>
                  <h2 className="font-serif text-4xl leading-tight sm:text-5xl">
                    <Link
                      href={`/experiments/${experiment.slug}`}
                      className="underline-offset-4 transition-colors hover:text-accent hover:underline focus-visible:text-accent focus-visible:underline"
                    >
                      {experiment.title}
                    </Link>
                  </h2>
                  <p className="mt-2 max-w-prose text-base leading-relaxed text-muted">{experiment.description}</p>
                  <a
                    href={experiment.source}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-block font-mono text-xs text-muted underline-offset-4 transition-colors hover:text-accent hover:underline focus-visible:underline"
                  >source ↗</a>
                  <Link
                    href={`/experiments/${experiment.slug}`}
                    className="ml-6 inline-block font-mono text-xs text-accent underline-offset-4 transition-colors hover:underline focus-visible:underline"
                  >
                    open experiment →
                  </Link>
                </div>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
