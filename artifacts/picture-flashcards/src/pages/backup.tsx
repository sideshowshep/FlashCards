import { ArrowLeft, Archive } from 'lucide-react';
import { Link } from 'wouter';
import { useListCards } from '@workspace/api-client-react';
import { BrandMark } from '@/components/brand-mark';
import { CardArchiveTools } from '@/components/card-archive-tools';

export default function Backup() {
  const cardsQuery = useListCards();

  return (
    <main className="paper-grain min-h-[100dvh] bg-[hsl(var(--background))] text-[hsl(var(--foreground))]">
      <div className="mx-auto min-h-[100dvh] w-full max-w-[1440px] px-5 py-5 sm:px-8 sm:py-7 lg:px-12">
        <header className="flex items-center justify-between">
          <BrandMark to="/admin" />
          <Link
            href="/admin"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[hsl(var(--border))] px-4 text-sm font-semibold hover:bg-[hsl(var(--muted))]"
            data-testid="link-back-to-cards"
          >
            <ArrowLeft size={16} /> Cards
          </Link>
        </header>

        <section className="mx-auto max-w-2xl pb-12 pt-10 sm:pt-16">
          <div className="mb-6 flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-[15px] bg-[hsl(var(--accent)/.2)] text-[hsl(var(--primary))]">
              <Archive size={22} strokeWidth={1.6} />
            </span>
            <div>
              <h1 className="font-serif text-3xl font-semibold tracking-[-0.04em]">Backup</h1>
              <p className="text-sm text-[hsl(var(--muted-foreground))]">Move cards and images between catalogues</p>
            </div>
          </div>
          {cardsQuery.isError ? (
            <div className="rounded-[20px] border border-[hsl(var(--destructive)/.3)] bg-[hsl(var(--destructive)/.07)] p-5 text-sm text-[hsl(var(--destructive))]" role="alert">
              Cards could not be loaded. Check your connection and try again.
            </div>
          ) : (
            <CardArchiveTools cards={cardsQuery.data ?? []} isLoading={cardsQuery.isLoading} />
          )}
        </section>
      </div>
    </main>
  );
}
