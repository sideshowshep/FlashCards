import { ClipboardList } from 'lucide-react';
import { BrandMark } from '@/components/brand-mark';
import { CatalogueTabs } from '@/components/catalogue-tabs';

export default function Tests() {
  return (
    <main className="paper-grain min-h-[100dvh] bg-[hsl(var(--background))] pb-24 text-[hsl(var(--foreground))]">
      <div className="mx-auto min-h-[100dvh] w-full max-w-[1440px] px-5 py-5 sm:px-8 sm:py-7 lg:px-12">
        <header className="flex items-center justify-between">
          <BrandMark to="/admin" />
        </header>
        <section className="grid min-h-[70dvh] place-items-center py-8 text-center">
          <div>
            <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-[18px] bg-[hsl(var(--accent)/.2)] text-[hsl(var(--primary))]">
              <ClipboardList size={25} strokeWidth={1.5} />
            </span>
            <h1 className="font-serif text-3xl font-semibold tracking-[-0.04em]">Tests</h1>
            <p className="mt-2 text-sm text-[hsl(var(--muted-foreground))]">No tests yet.</p>
          </div>
        </section>
      </div>
      <CatalogueTabs activeTab="tests" />
    </main>
  );
}
