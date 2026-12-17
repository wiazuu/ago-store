import type { ReactNode } from "react";

export function InfoPage({
  kicker,
  title,
  children,
}: {
  kicker: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="container-page py-12 sm:py-20">
      <article className="mx-auto max-w-3xl rounded-3xl border bg-card p-6 sm:p-10">
        <p className="section-kicker">{kicker}</p>
        <h1 className="font-display text-4xl">{title}</h1>
        <div className="mt-7 space-y-4 text-sm leading-7 text-muted-foreground">{children}</div>
      </article>
    </main>
  );
}
