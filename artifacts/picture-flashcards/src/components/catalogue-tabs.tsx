import { ClipboardList, Layers } from 'lucide-react';
import { Link } from 'wouter';

type CatalogueTabsProps = {
  activeTab: 'cards' | 'tests';
};

const tabClass = 'flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl font-mono text-[0.58rem] font-bold uppercase tracking-[0.12em] transition-colors';

export function CatalogueTabs({ activeTab }: CatalogueTabsProps) {
  return (
    <nav
      aria-label="Main sections"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[hsl(var(--border))] bg-[hsl(var(--card)/.96)] pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_30px_hsl(var(--foreground)/.06)] backdrop-blur-lg"
      data-testid="navigation-main-tabs"
    >
      <div className="mx-auto grid w-full max-w-[1440px] grid-cols-2 gap-2 px-5 py-2 sm:px-8 lg:px-12">
        <Link
          href="/"
          aria-current={activeTab === 'cards' ? 'page' : undefined}
          className={`${tabClass} ${activeTab === 'cards' ? 'bg-[hsl(var(--accent)/.3)] text-[hsl(var(--primary))]' : 'text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted)/.65)]'}`}
          data-testid="tab-cards"
        >
          <Layers size={19} aria-hidden="true" />
          Cards
        </Link>
        <Link
          href="/tests"
          aria-current={activeTab === 'tests' ? 'page' : undefined}
          className={`${tabClass} ${activeTab === 'tests' ? 'bg-[hsl(var(--accent)/.3)] text-[hsl(var(--primary))]' : 'text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted)/.65)]'}`}
          data-testid="tab-tests"
        >
          <ClipboardList size={19} aria-hidden="true" />
          Tests
        </Link>
      </div>
    </nav>
  );
}
