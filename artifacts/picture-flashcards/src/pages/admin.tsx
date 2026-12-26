import { useMemo, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { Archive, ChevronDown, CircleAlert, Eye, EyeOff, FolderOpen, LoaderCircle, Plus, Trash2 } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getGetCardsSummaryQueryKey,
  getListCardsQueryKey,
  getListTestsQueryKey,
  useDeleteCard,
  useGetCardsSummary,
  useHealthCheck,
  useCreateTest,
  useListCards,
  useRenameCategory,
  useUpdateCard,
} from '@workspace/api-client-react';
import type { Card } from '@workspace/api-client-react';
import { BrandMark } from '@/components/brand-mark';
import { CatalogueTabs } from '@/components/catalogue-tabs';
import { Switch } from '@/components/ui/switch';
import type { CardTextCase } from '@/lib/card-text';

function categoryKey(category: string | null | undefined) {
  return category?.trim().toLocaleLowerCase() ?? '';
}

const UNCATEGORISED_CATEGORY_KEY = '__uncategorised__';
const UNCATEGORISED_LABEL = 'Uncategorised';
const EXPANDED_CATEGORIES_STORAGE_KEY = 'picture-flashcards:admin-expanded-categories';

function takeSavedExpandedCategories() {
  try {
    const saved = sessionStorage.getItem(EXPANDED_CATEGORIES_STORAGE_KEY);
    sessionStorage.removeItem(EXPANDED_CATEGORIES_STORAGE_KEY);
    if (!saved) return new Set<string>();
    const categories: unknown = JSON.parse(saved);
    return Array.isArray(categories) && categories.every((category) => typeof category === 'string')
      ? new Set<string>(categories)
      : new Set<string>();
  } catch {
    return new Set<string>();
  }
}

function CatalogueThumbnail({
  src,
  muted,
  testId,
}: {
  src: string;
  muted: boolean;
  testId: string;
}) {
  const [loaded, setLoaded] = useState(false);
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);
  const imageSrc = retry === 0
    ? src
    : `${src}${src.includes('?') ? '&' : '?'}preview-retry=${retry}`;

  const retryOrFail = () => {
    if (retry < 1) setRetry(retry + 1);
    else setFailed(true);
  };

  return (
    <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[hsl(var(--muted))] sm:h-20 sm:w-20">
      {!failed && (
        <img
          src={imageSrc}
          alt=""
          loading="lazy"
          decoding="async"
          onLoad={(event) => {
            void event.currentTarget.decode()
              .then(() => setLoaded(true))
              .catch(retryOrFail);
          }}
          onError={retryOrFail}
          data-testid={testId}
          className={`h-full w-full object-cover transition-[filter,opacity,transform] duration-300 group-hover:scale-[1.04] ${loaded ? (muted ? 'opacity-40' : 'opacity-100') : 'opacity-0'} ${muted ? 'saturate-0' : ''}`}
        />
      )}
    </div>
  );
}

export default function Admin() {
  const queryClient = useQueryClient();
  const [deleteTarget, setDeleteTarget] = useState<Card | null>(null);
  const [renameTarget, setRenameTarget] = useState('');
  const [renameValue, setRenameValue] = useState('');
  const [renameError, setRenameError] = useState('');
  const [startOpen, setStartOpen] = useState(false);
  const [saveTestOpen, setSaveTestOpen] = useState(false);
  const [saveTestName, setSaveTestName] = useState('');
  const [saveTestError, setSaveTestError] = useState('');
  const [selectedStartCategories, setSelectedStartCategories] = useState<string[]>([]);
  const [startTextCase, setStartTextCase] = useState<CardTextCase>('upper');
  const [startClickToReveal, setStartClickToReveal] = useState(false);
  const [startShowCategory, setStartShowCategory] = useState(false);
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(takeSavedExpandedCategories);
  const [deleteError, setDeleteError] = useState('');
  const [visibilityError, setVisibilityError] = useState('');
  const renameTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const [, navigate] = useLocation();
  const allCardsQuery = useListCards();
  const summaryQuery = useGetCardsSummary();
  const healthQuery = useHealthCheck();
  const deleteCard = useDeleteCard();
  const updateCard = useUpdateCard();
  const renameCategoryMutation = useRenameCategory();
  const createTest = useCreateTest();
  const cards = allCardsQuery.data ?? [];
  const categories = useMemo(
    () => {
      const labels = new Map<string, string>();
      let hasUncategorised = false;
      for (const card of cards) {
        if (!card.isVisible) continue;
        if (card.category?.trim()) {
          const label = card.category.trim();
          labels.set(categoryKey(label), labels.get(categoryKey(label)) ?? label);
        } else {
          hasUncategorised = true;
        }
      }
      const options = Array.from(labels.entries())
        .map(([key, label]) => ({ key, label }))
        .sort((left, right) => left.label.localeCompare(right.label));
      if (hasUncategorised) {
        options.push({ key: UNCATEGORISED_CATEGORY_KEY, label: UNCATEGORISED_LABEL });
      }
      return options;
    },
    [cards],
  );
  const groupedCards = useMemo(() => {
    const groups = new Map<string, { label: string; cards: Card[] }>();
    for (const card of cards) {
      const key = categoryKey(card.category) || 'uncategorized';
      const group = groups.get(key) ?? {
        label: card.category?.trim() || UNCATEGORISED_LABEL,
        cards: [],
      };
      group.cards.push(card);
      groups.set(key, group);
    }
    return Array.from(groups.values())
      .sort((left, right) => {
        if (left.label === UNCATEGORISED_LABEL) return 1;
        if (right.label === UNCATEGORISED_LABEL) return -1;
        return left.label.localeCompare(right.label);
      })
      .map((group) => [group.label, group.cards] as const);
  }, [cards]);

  const openCreate = () => {
    navigate('/add');
  };

  const openStart = () => {
    setSelectedStartCategories([]);
    setStartTextCase('upper');
    setStartClickToReveal(false);
    setStartShowCategory(false);
    setStartOpen(true);
  };

  const toggleStartCategory = (key: string) => {
    setSelectedStartCategories((current) => (
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key]
    ));
  };

  const toggleCategory = (value: string) => {
    setExpandedCategories((current) => {
      const next = new Set(current);
      if (next.has(value)) {
        next.delete(value);
      } else {
        next.add(value);
      }
      return next;
    });
  };

  const clearRenameTimer = () => {
    if (renameTimerRef.current !== null) {
      window.clearTimeout(renameTimerRef.current);
      renameTimerRef.current = null;
    }
  };

  const startCategoryLongPress = (category: string) => {
    clearRenameTimer();
    longPressTriggeredRef.current = false;
    renameTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      setRenameTarget(category);
      setRenameValue(category);
      setRenameError('');
    }, 600);
  };

  const closeRenameDialog = () => {
    clearRenameTimer();
    longPressTriggeredRef.current = false;
    setRenameTarget('');
    setRenameError('');
  };

  const submitCategoryRename = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const newName = renameValue.trim();
    const currentName = renameTarget;
    if (!newName) {
      setRenameError('Enter a category name.');
      return;
    }
    renameCategoryMutation.mutate(
      { data: { category: currentName, newName } },
      {
        onSuccess: ({ updated }) => {
          if (updated === 0) {
            setRenameError('That category could not be found.');
            return;
          }
          setExpandedCategories((current) => {
            const next = new Set(current);
            const wasExpanded = next.delete(categoryKey(currentName));
            if (wasExpanded) next.add(categoryKey(newName));
            return next;
          });
          queryClient.invalidateQueries({ queryKey: getListCardsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetCardsSummaryQueryKey() });
          closeRenameDialog();
        },
        onError: () => setRenameError('The category could not be renamed. Try again.'),
      },
    );
  };

  const beginPractice = () => {
    if (!selectedStartCategories.length) return;
    navigate(`/practice?categories=${selectedStartCategories.map((item) => encodeURIComponent(item)).join(',')}&textCase=${encodeURIComponent(startTextCase)}&clickToReveal=${startClickToReveal && startTextCase !== 'none'}&showCategory=${startShowCategory}`);
  };

  const openSaveTest = () => {
    setSaveTestName('');
    setSaveTestError('');
    setSaveTestOpen(true);
  };

  const saveTest = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = saveTestName.trim();
    if (!name) {
      setSaveTestError('Enter a name for this test.');
      return;
    }
    createTest.mutate(
      {
        data: {
          name,
          categories: selectedStartCategories,
          textCase: startTextCase,
          clickToReveal: startClickToReveal && startTextCase !== 'none',
          showCategory: startShowCategory,
        },
      },
      {
        onSuccess: () => {
          void queryClient.invalidateQueries({ queryKey: getListTestsQueryKey() });
          setSaveTestOpen(false);
          setStartOpen(false);
          navigate('/tests');
        },
        onError: () => setSaveTestError('This test could not be saved. Try again.'),
      },
    );
  };

  const openEdit = (card: Card) => {
    try {
      sessionStorage.setItem(
        EXPANDED_CATEGORIES_STORAGE_KEY,
        JSON.stringify(Array.from(expandedCategories)),
      );
    } catch {
      // Keep navigation working if session storage is unavailable.
    }
    navigate(`/edit/${encodeURIComponent(card.id)}`);
  };

  const toggleCardVisibility = (event: React.MouseEvent<HTMLButtonElement>, card: Card) => {
    event.stopPropagation();
    setVisibilityError('');
    updateCard.mutate(
      {
        id: card.id,
        data: {
          title: card.title,
          category: card.category,
          isVisible: !card.isVisible,
        },
      },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListCardsQueryKey() });
        },
        onError: () => setVisibilityError(`Could not update whether ${card.title} is shown in practice.`),
      },
    );
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    setDeleteError('');
    deleteCard.mutate(
      { id: deleteTarget.id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListCardsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetCardsSummaryQueryKey() });
          setDeleteTarget(null);
        },
        onError: () => setDeleteError('The card could not be removed. Try again.'),
      },
    );
  };

  const isLoading = allCardsQuery.isLoading || summaryQuery.isLoading;

  return (
    <main className="paper-grain min-h-[100dvh] bg-[hsl(var(--background))] pb-24 text-[hsl(var(--foreground))]">
      <div className="mx-auto min-h-[100dvh] w-full max-w-[1440px] px-5 py-5 sm:px-8 sm:py-7 lg:px-12">
        <header className="flex items-center justify-between">
          <BrandMark to="/admin" />
          <div className="flex items-center gap-4">
            <div className="hidden items-center gap-2 font-mono text-[0.59rem] font-bold uppercase tracking-[0.15em] text-[hsl(var(--muted-foreground))] sm:flex" data-testid="status-sync">
              <span className={`h-2 w-2 rounded-full ${healthQuery.isError ? 'bg-[hsl(var(--destructive))]' : 'bg-[hsl(var(--secondary))]'}`} />
              {healthQuery.isLoading ? 'Checking shelf' : healthQuery.isError ? 'Offline' : 'Shared shelf ready'}
            </div>
            <button type="button" onClick={openStart} className="rounded-full bg-emerald-600 px-4 py-2 font-mono text-[0.6rem] font-bold uppercase tracking-[0.13em] text-white transition-colors hover:bg-emerald-700" data-testid="button-start">
              Start
            </button>
          </div>
        </header>

        <section className="pb-6 pt-5 sm:pb-8 sm:pt-7">
          <button type="button" onClick={openCreate} className="inline-flex h-12 w-fit items-center gap-2 rounded-xl bg-[hsl(var(--primary))] px-5 font-semibold text-[hsl(var(--primary-foreground))] shadow-[3px_3px_0_hsl(var(--foreground)/.16)] transition-transform hover:-translate-y-0.5 animate-lift-in" data-testid="button-add-card">
            <Plus size={18} /> Add picture
          </button>
        </section>

        <section className="pb-12 pt-0">
          {visibilityError && <p className="mb-5 rounded-xl border border-[hsl(var(--destructive)/.3)] bg-[hsl(var(--destructive)/.07)] px-4 py-3 text-sm text-[hsl(var(--destructive))]" role="alert">{visibilityError}</p>}
          {allCardsQuery.isError ? (
            <div className="rounded-[22px] border border-[hsl(var(--destructive)/.3)] bg-[hsl(var(--destructive)/.07)] px-6 py-12 text-center" role="alert" data-testid="status-catalogue-error">
              <CircleAlert className="mx-auto mb-3 text-[hsl(var(--destructive))]" size={24} />
              <h3 className="font-serif text-2xl font-semibold">The shelf is out of reach</h3>
              <p className="mt-2 text-sm text-[hsl(var(--muted-foreground))]">Check your connection, then refresh the catalogue.</p>
              <button type="button" onClick={() => void allCardsQuery.refetch()} className="mt-5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-4 py-2 text-sm font-semibold" data-testid="button-retry-catalogue">Try again</button>
            </div>
          ) : isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((item) => <div key={item} className="animate-pulse overflow-hidden rounded-[20px] border border-[hsl(var(--border))] bg-[hsl(var(--card))]"><div className="aspect-[4/5] bg-[hsl(var(--muted))]" /><div className="space-y-3 p-4"><div className="h-5 w-2/3 rounded bg-[hsl(var(--muted))]" /><div className="h-3 w-1/3 rounded bg-[hsl(var(--muted))]" /></div></div>)}
            </div>
          ) : cards.length === 0 ? (
            <div className="rounded-[22px] border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--card)/.45)] px-6 py-16 text-center">
              <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-[18px] bg-[hsl(var(--accent)/.2)] text-[hsl(var(--primary))]"><FolderOpen size={25} strokeWidth={1.5} /></span>
              <h3 className="font-serif text-2xl font-semibold">Start with one familiar thing</h3>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[hsl(var(--muted-foreground))]">A fruit, a shoe, a favorite cup — small, recognizable things make great first cards.</p>
              <button type="button" onClick={openCreate} className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-[hsl(var(--primary))] px-5 text-sm font-semibold text-[hsl(var(--primary-foreground))]" data-testid="button-empty-add-card"><Plus size={16} /> Add picture</button>
            </div>
          ) : (
            <div className="space-y-10">
              {groupedCards.map(([group, groupCards]) => (
                <section key={group} aria-labelledby={`category-${group.replace(/\s+/g, '-').toLowerCase()}`}>
                  {(() => {
                    const groupKey = categoryKey(group) || 'uncategorized';
                    const isExpanded = expandedCategories.has(groupKey);
                    const canRenameCategory = groupCards.some((card) => Boolean(card.category?.trim()));
                    return (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            if (longPressTriggeredRef.current) {
                              longPressTriggeredRef.current = false;
                              return;
                            }
                            toggleCategory(groupKey);
                          }}
                          onPointerDown={(event) => {
                            if (canRenameCategory && event.button === 0) startCategoryLongPress(group);
                          }}
                          onPointerUp={clearRenameTimer}
                          onPointerLeave={clearRenameTimer}
                          onPointerCancel={() => {
                            clearRenameTimer();
                            longPressTriggeredRef.current = false;
                          }}
                          onContextMenu={(event) => event.preventDefault()}
                          className="mb-4 flex w-full select-none items-center gap-3 text-left"
                          aria-expanded={isExpanded}
                          aria-controls={`category-content-${group.replace(/\s+/g, '-').toLowerCase()}`}
                          title={canRenameCategory ? 'Long press to rename this category' : undefined}
                          data-testid={`button-toggle-category-${groupKey}`}
                        >
                          <h3 id={`category-${group.replace(/\s+/g, '-').toLowerCase()}`} className="font-serif text-2xl font-semibold tracking-[-0.04em]">{group}</h3>
                          <span className="rounded-full bg-[hsl(var(--muted))] px-2.5 py-1 font-mono text-[0.58rem] font-bold uppercase tracking-[0.12em] text-[hsl(var(--muted-foreground))]">{groupCards.length}</span>
                          <ChevronDown size={18} className={`ml-auto text-[hsl(var(--muted-foreground))] transition-transform ${isExpanded ? 'rotate-180' : ''}`} aria-hidden="true" />
                        </button>
                        {isExpanded && (
                          <div id={`category-content-${group.replace(/\s+/g, '-').toLowerCase()}`} className="mb-8 overflow-hidden rounded-[20px] border border-[hsl(var(--border))] bg-[hsl(var(--card)/.7)]">
                            {groupCards.map((card) => (
                              <article
                                key={card.id}
                                role="button"
                                tabIndex={0}
                                aria-label={`Edit ${card.title}`}
                                onClick={() => openEdit(card)}
                                onKeyDown={(event) => {
                                  if (event.target !== event.currentTarget) return;
                                  if (event.key === 'Enter' || event.key === ' ') {
                                    event.preventDefault();
                                    openEdit(card);
                                  }
                                }}
                                className="group flex cursor-pointer items-center gap-3 border-b border-[hsl(var(--border)/.7)] p-3 transition-colors hover:bg-[hsl(var(--muted)/.35)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--primary))] last:border-b-0 sm:gap-4 sm:p-4"
                                data-testid={`card-catalogue-${card.id}`}
                              >
                                <button type="button" onClick={(event) => { event.stopPropagation(); setDeleteTarget(card); setDeleteError(''); }} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-[hsl(var(--destructive))] transition-colors hover:bg-[hsl(var(--destructive)/.1)]" aria-label={`Delete ${card.title}`} data-testid={`button-delete-card-${card.id}`}><Trash2 size={19} /></button>
                                <CatalogueThumbnail
                                  key={card.imageUrl}
                                  src={card.imageUrl}
                                  muted={!card.isVisible}
                                  testId={`img-catalogue-${card.id}`}
                                />
                                <div className="min-w-0 flex-1">
                                  <h3 className={`truncate font-serif text-xl font-semibold tracking-[-0.035em] ${card.isVisible ? 'text-[hsl(var(--foreground))]' : 'text-[hsl(var(--muted-foreground))] opacity-70'}`} data-testid={`text-card-title-${card.id}`}>{card.title}</h3>
                                </div>
                                <button
                                  type="button"
                                  onClick={(event) => toggleCardVisibility(event, card)}
                                  disabled={updateCard.isPending}
                                  aria-label={`${card.isVisible ? 'Hide' : 'Show'} ${card.title} in practice`}
                                  aria-pressed={card.isVisible}
                                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg transition-colors disabled:cursor-wait disabled:opacity-50 ${card.isVisible ? 'text-emerald-600 hover:bg-emerald-500/10' : 'text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]'}`}
                                  data-testid={`button-toggle-visibility-${card.id}`}
                                  title={card.isVisible ? 'Hide from practice' : 'Show in practice'}
                                >
                                  {card.isVisible ? <Eye size={21} /> : <EyeOff size={21} />}
                                </button>
                              </article>
                            ))}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </section>
              ))}
            </div>
          )}
          <div className="mt-8 flex justify-center">
            <button
              type="button"
              onClick={() => navigate('/backup')}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card)/.7)] px-5 text-sm font-semibold text-[hsl(var(--foreground))] transition-colors hover:bg-[hsl(var(--muted))]"
              data-testid="button-open-backup"
            >
              <Archive size={16} /> Backup
            </button>
          </div>
        </section>

      </div>

      {startOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[hsl(var(--foreground)/.38)] p-5 backdrop-blur-[3px]" role="presentation">
          <div className="animate-lift-in w-full max-w-md rounded-[24px] border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 shadow-[0_24px_80px_hsl(var(--foreground)/.22)] sm:p-8" role="dialog" aria-modal="true" aria-labelledby="start-title" data-testid="dialog-start-practice">
            <p className="font-mono text-[0.61rem] font-bold uppercase tracking-[0.18em] text-[hsl(var(--primary))]">Choose a practice set</p>
            <h2 id="start-title" className="mt-2 font-serif text-3xl font-semibold leading-tight tracking-[-0.045em]">What should we practise?</h2>
            <p className="mt-3 text-sm leading-relaxed text-[hsl(var(--muted-foreground))]">Choose one or more categories for this slideshow.</p>
            <div className="mt-6 max-h-[42dvh] space-y-2 overflow-y-auto">
              {categories.length > 0 ? categories.map((item) => {
                const selected = selectedStartCategories.includes(item.key);
                return (
                  <label key={item.key} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-4 transition-colors ${selected ? 'border-[hsl(var(--primary))] bg-[hsl(var(--accent)/.14)]' : 'border-[hsl(var(--border))] hover:bg-[hsl(var(--muted)/.55)]'}`}>
                    <input type="checkbox" checked={selected} onChange={() => toggleStartCategory(item.key)} className="h-4 w-4 accent-[hsl(var(--primary))]" data-testid={`checkbox-start-category-${item.key}`} />
                    <span className="font-medium">{item.label}</span>
                  </label>
                );
              }) : (
                <p className="rounded-xl bg-[hsl(var(--muted)/.55)] p-4 text-sm text-[hsl(var(--muted-foreground))]">Add a card with a category before starting practice.</p>
              )}
            </div>
            <label className="mt-5 block">
              <span className="mb-2 block font-mono text-[0.61rem] font-bold uppercase tracking-[0.16em] text-[hsl(var(--muted-foreground))]">Text Case</span>
              <select value={startTextCase} onChange={(event) => {
                const nextTextCase = event.target.value as CardTextCase;
                setStartTextCase(nextTextCase);
                if (nextTextCase === 'none') setStartClickToReveal(false);
              }} className="h-11 w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card)/.75)] px-3 text-sm font-medium text-[hsl(var(--foreground))]" data-testid="select-start-text-case">
                <option value="upper">Upper case</option>
                <option value="mixed">Mixed case</option>
                <option value="lower">Lower case</option>
                <option value="none">No Text</option>
              </select>
            </label>
            {startTextCase !== 'none' && (
              <div className="mt-4 flex items-center justify-between gap-4 rounded-xl border border-[hsl(var(--border))] px-4 py-3" data-testid="option-click-to-reveal">
                <div>
                  <p className="text-sm font-semibold">Click to Reveal</p>
                  <p className="mt-0.5 text-xs text-[hsl(var(--muted-foreground))]">Show the label after a tap or click.</p>
                </div>
                <Switch
                  checked={startClickToReveal}
                  onCheckedChange={setStartClickToReveal}
                  aria-label="Click to Reveal"
                  data-testid="switch-click-to-reveal"
                />
              </div>
            )}
            <div className="mt-4 flex items-center justify-between gap-4 rounded-xl border border-[hsl(var(--border))] px-4 py-3" data-testid="option-show-category">
              <div>
                <p className="text-sm font-semibold">Show category</p>
                <p className="mt-0.5 text-xs text-[hsl(var(--muted-foreground))]">Display it above each picture.</p>
              </div>
              <Switch
                checked={startShowCategory}
                onCheckedChange={setStartShowCategory}
                aria-label="Show category"
                data-testid="switch-show-category"
              />
            </div>
            <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setStartOpen(false)} className="h-11 rounded-xl px-4 text-sm font-semibold text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]" data-testid="button-cancel-start">Cancel</button>
              <button type="button" onClick={openSaveTest} disabled={!selectedStartCategories.length} className="h-11 rounded-xl border border-[hsl(var(--border))] px-4 text-sm font-semibold text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))] disabled:cursor-not-allowed disabled:opacity-50" data-testid="button-save-as-test">Save as Test</button>
              <button type="button" onClick={beginPractice} disabled={!selectedStartCategories.length} className="h-11 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50" data-testid="button-confirm-start">Start</button>
            </div>
          </div>
        </div>
      )}

      {saveTestOpen && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-[hsl(var(--foreground)/.42)] p-5 backdrop-blur-[3px]" role="presentation">
          <form onSubmit={saveTest} className="animate-lift-in w-full max-w-md rounded-[24px] border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 shadow-[0_24px_80px_hsl(var(--foreground)/.22)] sm:p-8" role="dialog" aria-modal="true" aria-labelledby="save-test-title" data-testid="dialog-save-test">
            <p className="font-mono text-[0.61rem] font-bold uppercase tracking-[0.18em] text-[hsl(var(--primary))]">Save this setup</p>
            <h2 id="save-test-title" className="mt-2 font-serif text-3xl font-semibold leading-tight tracking-[-0.045em]">Name your test</h2>
            <label className="mt-5 block">
              <span className="mb-2 block font-mono text-[0.61rem] font-bold uppercase tracking-[0.16em] text-[hsl(var(--muted-foreground))]">Test name</span>
              <input
                autoFocus
                value={saveTestName}
                onChange={(event) => setSaveTestName(event.target.value)}
                maxLength={80}
                className="h-12 w-full rounded-xl border border-[hsl(var(--input))] bg-[hsl(var(--background)/.45)] px-4 text-base text-[hsl(var(--foreground))]"
                data-testid="input-save-test-name"
              />
            </label>
            {saveTestError && <p className="mt-3 text-sm text-[hsl(var(--destructive))]" role="alert" data-testid="status-save-test-error">{saveTestError}</p>}
            <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setSaveTestOpen(false)} className="h-11 rounded-xl px-4 text-sm font-semibold text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]" data-testid="button-cancel-save-test">Cancel</button>
              <button type="submit" disabled={createTest.isPending} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[hsl(var(--primary))] px-5 text-sm font-semibold text-[hsl(var(--primary-foreground))] disabled:opacity-70" data-testid="button-confirm-save-test">
                {createTest.isPending && <LoaderCircle size={15} className="animate-spin" />} Save Test
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[hsl(var(--foreground)/.38)] p-5 backdrop-blur-[3px]" role="presentation">
          <div className="animate-lift-in w-full max-w-md rounded-[24px] border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 shadow-[0_24px_80px_hsl(var(--foreground)/.22)] sm:p-8" role="dialog" aria-modal="true" aria-labelledby="delete-title" data-testid="dialog-delete-card">
            <p className="font-mono text-[0.61rem] font-bold uppercase tracking-[0.18em] text-[hsl(var(--destructive))]">Remove picture</p>
            <h2 id="delete-title" className="mt-2 font-serif text-3xl font-semibold leading-tight tracking-[-0.045em]">Delete {deleteTarget.title}</h2>
            <p className="mt-3 text-sm leading-relaxed text-[hsl(var(--muted-foreground))]">This cannot be undone. The picture will disappear from practice for everyone using this catalogue.</p>
            {deleteError && <p className="mt-4 text-sm text-[hsl(var(--destructive))]" role="alert" data-testid="status-delete-error">{deleteError}</p>}
            <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setDeleteTarget(null)} className="h-11 rounded-xl px-4 text-sm font-semibold text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]" data-testid="button-cancel-delete">Keep it</button>
              <button type="button" onClick={confirmDelete} disabled={deleteCard.isPending} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[hsl(var(--destructive))] px-5 text-sm font-semibold text-[hsl(var(--destructive-foreground))] disabled:opacity-70" data-testid="button-confirm-delete">
                {deleteCard.isPending && <LoaderCircle size={15} className="animate-spin" />} Remove
              </button>
            </div>
          </div>
        </div>
      )}
      {renameTarget && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[hsl(var(--foreground)/.38)] p-5 backdrop-blur-[3px]" role="presentation">
          <form onSubmit={submitCategoryRename} className="animate-lift-in w-full max-w-md rounded-[24px] border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 shadow-[0_24px_80px_hsl(var(--foreground)/.22)] sm:p-8" role="dialog" aria-modal="true" aria-labelledby="rename-category-title" data-testid="dialog-rename-category">
            <p className="font-mono text-[0.61rem] font-bold uppercase tracking-[0.18em] text-[hsl(var(--primary))]">Rename category</p>
            <h2 id="rename-category-title" className="mt-2 font-serif text-3xl font-semibold leading-tight tracking-[-0.045em]">Change “{renameTarget}”</h2>
            <p className="mt-3 text-sm leading-relaxed text-[hsl(var(--muted-foreground))]">This updates the category name on every card in this group.</p>
            <label className="mt-5 block">
              <span className="mb-2 block font-mono text-[0.61rem] font-bold uppercase tracking-[0.16em] text-[hsl(var(--muted-foreground))]">New name</span>
              <input
                autoFocus
                value={renameValue}
                onChange={(event) => setRenameValue(event.target.value)}
                maxLength={60}
                className="h-12 w-full rounded-xl border border-[hsl(var(--input))] bg-[hsl(var(--background)/.45)] px-4 text-base text-[hsl(var(--foreground))]"
                data-testid="input-rename-category"
              />
            </label>
            {renameError && <p className="mt-3 text-sm text-[hsl(var(--destructive))]" role="alert" data-testid="status-rename-category-error">{renameError}</p>}
            <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button type="button" onClick={closeRenameDialog} className="h-11 rounded-xl px-4 text-sm font-semibold text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]" data-testid="button-cancel-rename-category">Cancel</button>
              <button type="submit" disabled={renameCategoryMutation.isPending} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[hsl(var(--primary))] px-5 text-sm font-semibold text-[hsl(var(--primary-foreground))] disabled:opacity-70" data-testid="button-confirm-rename-category">
                {renameCategoryMutation.isPending && <LoaderCircle size={15} className="animate-spin" />} Save name
              </button>
            </div>
          </form>
        </div>
      )}
      <CatalogueTabs activeTab="cards" />
    </main>
  );
}