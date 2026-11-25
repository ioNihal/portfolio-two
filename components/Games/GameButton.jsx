export default function GameButton({ children, className = "", ...props }) {
  return (
    <button
      className={`cursor-pointer font-mono text-sm text-foreground underline-offset-4 transition-colors hover:text-accent hover:underline focus-visible:text-accent focus-visible:underline disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
