import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { ClipboardList, LoaderCircle, Pencil, Play, Trash2 } from 'lucide-react';
import {
  getListTestsQueryKey,
  useDeleteTest,
  useListCards,
  useListTests,
  useRenameTest,
} from '@workspace/api-client-react';
import type { SavedTest } from '@workspace/api-client-react';
import { BrandMark } from '@/components/brand-mark';
import { CatalogueTabs } from '@/components/catalogue-tabs';

function categoryKey(value: string | null | undefined) {
  return value?.trim().toLocaleLowerCase() ?? '';
}

function practiceUrl(savedTest: SavedTest) {
  const categories = savedTest.categories.map((category) => encodeURIComponent(category)).join(',');
  return `/practice?categories=${categories}&textCase=${encodeURIComponent(savedTest.textCase)}&clickToReveal=${savedTest.clickToReveal}&showCategory=${savedTest.showCategory}`;
}

export default function Tests() {
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();
  const testsQuery = useListTests();
  const cardsQuery = useListCards();
  const renameTest = useRenameTest();
  const deleteTest = useDeleteTest();
  const [renameTarget, setRenameTarget] = useState<SavedTest | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameError, setRenameError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<SavedTest | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const tests = testsQuery.data ?? [];
  const cards = cardsQuery.data ?? [];

  const categoryLabels = (savedTest: SavedTest) => savedTest.categories.map((key) => {
    if (key === '__uncategorised__') return 'Uncategorised';
    return cards.find((card) => categoryKey(card.category) === key)?.category ?? key;
  });

  const submitRename = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!renameTarget) return;
    const name = renameValue.trim();
    if (!name) {
      setRenameError('Enter a name for this test.');
      return;
    }
    renameTest.mutate(
      { id: renameTarget.id, data: { name } },
      {
        onSuccess: () => {
          void queryClient.invalidateQueries({ queryKey: getListTestsQueryKey() });
          setRenameTarget(null);
          setRenameError('');
        },
        onError: () => setRenameError('This test could not be renamed. Try again.'),
      },
    );
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    deleteTest.mutate(
      { id: deleteTarget.id },
      {
        onSuccess: () => {
          void queryClient.invalidateQueries({ queryKey: getListTestsQueryKey() });
          setDeleteTarget(null);
          setDeleteError('');
        },
        onError: () => setDeleteError('This test could not be deleted. Try again.'),
      },
    );
  };

  return (
    <main className="paper-grain min-h-[100dvh] bg-[hsl(var(--background))] pb-24 text-[hsl(var(--foreground))]">
      <div className="mx-auto min-h-[100dvh] w-full max-w-[1440px] px-5 py-5 sm:px-8 sm:py-7 lg:px-12">
        <header className="flex items-center justify-between">
          <BrandMark to="/admin" />
        </header>
        <section className="pb-10 pt-8">
          <div className="mb-6 flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-[15px] bg-[hsl(var(--accent)/.2)] text-[hsl(var(--primary))]">
              <ClipboardList size={22} strokeWidth={1.5} />
            </span>
            <div>
              <h1 className="font-serif text-3xl font-semibold tracking-[-0.04em]">Tests</h1>
              <p className="text-sm text-[hsl(var(--muted-foreground))]">Saved slideshow setups</p>
            </div>
          </div>
          {testsQuery.isLoading ? (
            <div className="rounded-[20px] border border-[hsl(var(--border))] bg-[hsl(var(--card)/.7)] p-6 text-sm text-[hsl(var(--muted-foreground))]">Loading tests…</div>
          ) : testsQuery.isError ? (
            <div className="rounded-[20px] border border-[hsl(var(--destructive)/.3)] bg-[hsl(var(--destructive)/.07)] p-6 text-sm text-[hsl(var(--destructive))]" role="alert">Saved tests could not be loaded. Check your connection and try again.</div>
          ) : tests.length === 0 ? (
            <div className="rounded-[20px] border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--card)/.5)] px-6 py-14 text-center">
              <p className="font-serif text-2xl font-semibold">No tests yet</p>
              <p className="mt-2 text-sm text-[hsl(var(--muted-foreground))]">Choose slideshow options on Cards, then select Save as Test.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {tests.map((savedTest) => {
                return (
                  <article key={savedTest.id} className="rounded-[20px] border border-[hsl(var(--border))] bg-[hsl(var(--card)/.75)] p-4 sm:p-5" data-testid={`card-saved-test-${savedTest.id}`}>
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                      <div className="min-w-0 flex-1">
                        <h2 className="truncate font-serif text-xl font-semibold tracking-[-0.035em]">{savedTest.name}</h2>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button type="button" onClick={() => navigate(practiceUrl(savedTest))} className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700" data-testid={`button-start-test-${savedTest.id}`}><Play size={15} /> Start</button>
                        <button type="button" onClick={() => { setRenameTarget(savedTest); setRenameValue(savedTest.name); setRenameError(''); }} className="grid h-10 w-10 place-items-center rounded-xl border border-[hsl(var(--border))] text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))]" aria-label={`Rename ${savedTest.name}`} data-testid={`button-rename-test-${savedTest.id}`}><Pencil size={16} /></button>
                        <button type="button" onClick={() => { setDeleteTarget(savedTest); setDeleteError(''); }} className="grid h-10 w-10 place-items-center rounded-xl text-[hsl(var(--destructive))] hover:bg-[hsl(var(--destructive)/.1)]" aria-label={`Delete ${savedTest.name}`} data-testid={`button-delete-test-${savedTest.id}`}><Trash2 size={17} /></button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
      <CatalogueTabs activeTab="tests" />
      {renameTarget && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[hsl(var(--foreground)/.38)] p-5 backdrop-blur-[3px]" role="presentation">
          <form onSubmit={submitRename} className="w-full max-w-md rounded-[24px] border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 shadow-[0_24px_80px_hsl(var(--foreground)/.22)] sm:p-8" role="dialog" aria-modal="true" aria-labelledby="rename-test-title" data-testid="dialog-rename-test">
            <h2 id="rename-test-title" className="font-serif text-3xl font-semibold">Rename test</h2>
            <div className="mt-4 rounded-xl bg-[hsl(var(--muted)/.55)] p-4" data-testid="rename-test-details">
              <p className="font-mono text-[0.58rem] font-bold uppercase tracking-[0.14em] text-[hsl(var(--muted-foreground))]">Categories</p>
              <p className="mt-1 text-sm font-medium">{categoryLabels(renameTarget).join(', ') || 'No categories'}</p>
              <p className="mt-2 font-mono text-[0.62rem] font-bold uppercase tracking-[0.1em] text-[hsl(var(--muted-foreground))]">
                {renameTarget.textCase === 'none' ? 'No text' : `${renameTarget.textCase} case`}
                {renameTarget.clickToReveal ? ' · click to reveal' : ''}
                {renameTarget.showCategory ? ' · category shown' : ''}
              </p>
            </div>
            <label className="mt-5 block">
              <span className="mb-2 block font-mono text-[0.61rem] font-bold uppercase tracking-[0.16em] text-[hsl(var(--muted-foreground))]">Test name</span>
              <input autoFocus value={renameValue} onChange={(event) => setRenameValue(event.target.value)} maxLength={80} className="h-12 w-full rounded-xl border border-[hsl(var(--input))] bg-[hsl(var(--background)/.45)] px-4 text-base" data-testid="input-rename-test" />
            </label>
            {renameError && <p className="mt-3 text-sm text-[hsl(var(--destructive))]" role="alert">{renameError}</p>}
            <div className="mt-7 flex justify-end gap-3">
              <button type="button" onClick={() => setRenameTarget(null)} className="h-11 rounded-xl px-4 text-sm font-semibold text-[hsl(var(--muted-foreground))]">Cancel</button>
              <button type="submit" disabled={renameTest.isPending} className="inline-flex h-11 items-center gap-2 rounded-xl bg-[hsl(var(--primary))] px-5 text-sm font-semibold text-[hsl(var(--primary-foreground))]" data-testid="button-confirm-rename-test">
                {renameTest.isPending && <LoaderCircle size={15} className="animate-spin" />} Save
              </button>
            </div>
          </form>
        </div>
      )}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[hsl(var(--foreground)/.38)] p-5 backdrop-blur-[3px]" role="presentation">
          <div className="w-full max-w-md rounded-[24px] border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 shadow-[0_24px_80px_hsl(var(--foreground)/.22)] sm:p-8" role="dialog" aria-modal="true" aria-labelledby="delete-test-title" data-testid="dialog-delete-test">
            <h2 id="delete-test-title" className="font-serif text-3xl font-semibold">Delete {deleteTarget.name}?</h2>
            <p className="mt-3 text-sm text-[hsl(var(--muted-foreground))]">This saved test configuration will be removed.</p>
            {deleteError && <p className="mt-3 text-sm text-[hsl(var(--destructive))]" role="alert">{deleteError}</p>}
            <div className="mt-7 flex justify-end gap-3">
              <button type="button" onClick={() => setDeleteTarget(null)} className="h-11 rounded-xl px-4 text-sm font-semibold text-[hsl(var(--muted-foreground))]">Keep test</button>
              <button type="button" onClick={confirmDelete} disabled={deleteTest.isPending} className="inline-flex h-11 items-center gap-2 rounded-xl bg-[hsl(var(--destructive))] px-5 text-sm font-semibold text-[hsl(var(--destructive-foreground))]" data-testid="button-confirm-delete-test">
                {deleteTest.isPending && <LoaderCircle size={15} className="animate-spin" />} Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
