import Link from "next/link";

export const metadata = {
  title: "Games · Nihal K",
  description: "A small collection of browser games and interaction experiments.",
  alternates: { canonical: "https://www.nihalu.com/games" },
};

const games = [
  { title: "2048", href: "/games/2048", input: "keyboard / swipe", description: "Combine tiles. Try not to run out of room." },
  { title: "Snake", href: "/games/snake", input: "keyboard / swipe", description: "A tiny grid, a growing problem." },
  { title: "Tic-tac-toe", href: "/games/tic-tac-toe", input: "click / tap", description: "Play X. The computer has read the whole game tree." },
  { title: "Flappy", href: "/games/flappy", input: "space / click / tap", description: "One button. Unreasonably difficult." },
];

export default function GamesPage() {
  return (
    <main className="min-h-svh bg-background px-6 py-24 text-foreground">
      <div className="mx-auto w-full max-w-4xl">
        <Link href="/" className="font-mono text-[13px] text-muted underline-offset-4 transition-colors hover:text-accent hover:underline focus-visible:underline">← home</Link>
        <header className="mt-10 max-w-2xl">
          <p className="font-mono text-xs text-accent">a small detour</p>
          <h1 className="mt-3 font-serif text-6xl leading-[1.05] text-balance sm:text-7xl">Do something.</h1>
          <p className="mt-4 font-serif text-xl leading-snug text-foreground/80 sm:text-2xl">Small browser games, made as a break from building interfaces.</p>
        </header>
        <ul className="mt-20 divide-y divide-border-main">
          {games.map((game, index) => (
            <li key={game.href} className="py-9 first:pt-0 sm:grid sm:grid-cols-[9rem_1fr] sm:gap-8">
              <p className="mb-3 font-mono text-xs text-subtle sm:mb-0 sm:pt-2">0{index + 1} · {game.input}</p>
              <div>
                <h2 className="font-serif text-4xl leading-tight sm:text-5xl">
                  <Link href={game.href} prefetch={false} className="underline-offset-4 transition-colors hover:text-accent hover:underline focus-visible:text-accent focus-visible:underline">{game.title} ↗</Link>
                </h2>
                <p className="mt-2 max-w-prose text-base leading-relaxed text-muted">{game.description}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
