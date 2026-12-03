import Link from "next/link";

export default function ExperimentDetail({ experiment, children }) {
  return (
    <main className="min-h-svh bg-background px-6 py-12 text-foreground sm:py-20">
      <div className="mx-auto w-full max-w-5xl">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/experiments"
            className="font-mono text-[13px] text-muted underline-offset-4 transition-colors hover:text-accent hover:underline focus-visible:underline"
          >
            ← experiments
          </Link>
          <p className="font-mono text-xs text-subtle">{experiment.number} / 02</p>
        </div>

        <header className="mt-12 max-w-3xl sm:mt-16">
          <p className="font-mono text-xs text-accent">{experiment.input}</p>
          <h1 className="mt-3 font-serif text-5xl leading-[1.05] text-balance sm:text-7xl">
            {experiment.title}
          </h1>
          <p className="mt-5 max-w-2xl font-serif text-xl leading-snug text-foreground/80 sm:text-2xl">
            {experiment.description}
          </p>
        </header>

        <section className="mt-10 w-full max-w-lg sm:mt-14" aria-label={`${experiment.title} interactive canvas`}>
          {children}
        </section>

        <footer className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-border-main pt-5 font-mono text-xs">
          <p className="text-muted">A small experiment, made with HTML canvas.</p>
          <a
            href={experiment.source}
            target="_blank"
            rel="noopener noreferrer"
            className="text-muted underline-offset-4 transition-colors hover:text-accent hover:underline focus-visible:underline"
          >
            view source ↗
          </a>
        </footer>
      </div>
    </main>
  );
}
