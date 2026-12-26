import { useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Download, LoaderCircle, Upload } from 'lucide-react';
import {
  getGetCardsSummaryQueryKey,
  getListCardsQueryKey,
  useCreateCard,
  useUpdateCard,
} from '@workspace/api-client-react';
import type { Card } from '@workspace/api-client-react';

const UNCATEGORISED_KEY = '__uncategorised__';
const MAX_ARCHIVE_BYTES = 100 * 1024 * 1024;
const MAX_IMAGE_DATA_LENGTH = 30 * 1024 * 1024;
const IMAGE_DATA_URL_PATTERN = /^data:image\/(?:jpeg|png|webp|heic|heif);base64,[A-Za-z0-9+/]*={0,2}$/i;

type ArchiveCard = {
  title: string;
  note: string;
  category: string | null;
  imageData: string;
  isVisible: boolean;
};

function categoryKey(category: string | null | undefined) {
  return category?.trim().toLocaleLowerCase() ?? '';
}

function cardCategoryKey(category: string | null | undefined) {
  return categoryKey(category) || UNCATEGORISED_KEY;
}

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('An image could not be read.'));
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('An image could not be converted for export.'));
        return;
      }
      resolve(reader.result);
    };
    reader.readAsDataURL(blob);
  });
}

function getFullImageCrop(imageData: string) {
  return new Promise<{ x: number; y: number; width: number; height: number }>((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      if (!image.naturalWidth || !image.naturalHeight) {
        reject(new Error('An imported image has no readable dimensions.'));
        return;
      }
      resolve({
        x: 0,
        y: 0,
        width: image.naturalWidth,
        height: image.naturalHeight,
      });
    };
    image.onerror = () => reject(new Error('An imported image could not be decoded.'));
    image.src = imageData;
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateArchive(value: unknown): ArchiveCard[] {
  if (
    !isRecord(value)
    || value.format !== 'picture-flashcards-cards'
    || value.version !== 1
    || !Array.isArray(value.cards)
  ) {
    throw new Error('This is not a supported Picture Flashcards export file.');
  }

  return value.cards.map((candidate, index) => {
    if (
      !isRecord(candidate)
      || typeof candidate.title !== 'string'
      || !candidate.title.trim()
      || (candidate.note !== undefined && typeof candidate.note !== 'string')
      || (candidate.category !== null && typeof candidate.category !== 'string')
      || (candidate.isVisible !== undefined && typeof candidate.isVisible !== 'boolean')
      || typeof candidate.imageData !== 'string'
      || candidate.imageData.length > MAX_IMAGE_DATA_LENGTH
      || !IMAGE_DATA_URL_PATTERN.test(candidate.imageData)
    ) {
      throw new Error(`Card ${index + 1} is invalid or has an unsupported image.`);
    }
    return {
      title: candidate.title.trim(),
      note: typeof candidate.note === 'string' ? candidate.note : '',
      category: typeof candidate.category === 'string' ? candidate.category : null,
      imageData: candidate.imageData,
      isVisible: candidate.isVisible !== false,
    };
  });
}

export function CardArchiveTools({ cards, isLoading }: { cards: Card[]; isLoading: boolean }) {
  const queryClient = useQueryClient();
  const createCard = useCreateCard();
  const updateCard = useUpdateCard();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedCategories, setSelectedCategories] = useState<string[] | null>(null);
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);
  const [status, setStatus] = useState('');

  const categories = useMemo(() => {
    const options = new Map<string, { key: string; label: string; count: number }>();
    for (const card of cards) {
      const key = cardCategoryKey(card.category);
      const existing = options.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        options.set(key, {
          key,
          label: card.category?.trim() || 'Uncategorised',
          count: 1,
        });
      }
    }
    return [...options.values()].sort((left, right) => left.label.localeCompare(right.label));
  }, [cards]);

  const effectiveSelectedCategories = selectedCategories ?? categories.map((category) => category.key);

  const toggleCategory = (key: string) => {
    setSelectedCategories((current) => {
      const selected = current ?? categories.map((category) => category.key);
      return selected.includes(key)
        ? selected.filter((selectedKey) => selectedKey !== key)
        : [...selected, key];
    });
  };

  const exportSelected = async () => {
    const selectedCards = cards.filter((card) => effectiveSelectedCategories.includes(cardCategoryKey(card.category)));
    if (selectedCards.length === 0) {
      setStatus('Select at least one category to export.');
      return;
    }

    setBusy('export');
    setStatus('Preparing your cards and images…');
    try {
      const archiveCards: ArchiveCard[] = [];
      for (let index = 0; index < selectedCards.length; index += 1) {
        const card = selectedCards[index];
        setStatus(`Preparing image ${index + 1} of ${selectedCards.length}…`);
        const imageResponse = await fetch(card.imageUrl);
        if (!imageResponse.ok) throw new Error(`Could not download the image for “${card.title}”.`);
        archiveCards.push({
          title: card.title,
          note: card.note,
          category: card.category,
          imageData: await blobToDataUrl(await imageResponse.blob()),
          isVisible: card.isVisible,
        });
      }
      const archive = {
        format: 'picture-flashcards-cards',
        version: 1,
        exportedAt: new Date().toISOString(),
        cards: archiveCards,
      };
      const file = new Blob([JSON.stringify(archive)], { type: 'application/json' });
      if (file.size > MAX_ARCHIVE_BYTES) {
      throw new Error('This export is larger than 100 MB. Select fewer categories and try again.');
      }
      const downloadUrl = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `picture-flashcards-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
      setStatus(`Exported ${archiveCards.length} card${archiveCards.length === 1 ? '' : 's'} with images.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The cards could not be exported.');
    } finally {
      setBusy(null);
    }
  };

  const importFile = async (file: File) => {
    if (file.size > MAX_ARCHIVE_BYTES) {
      setStatus('This export file is too large to import (maximum 100 MB).');
      return;
    }

    setBusy('import');
    setStatus('Checking the export file…');
    try {
      const archiveCards = validateArchive(JSON.parse(await file.text()) as unknown);
      if (archiveCards.length === 0) {
        setStatus('This export file contains no cards.');
        return;
      }

      let imported = 0;
      let failed = 0;
      let visibilityRestoreFailed = 0;
      for (let index = 0; index < archiveCards.length; index += 1) {
        const card = archiveCards[index];
        setStatus(`Importing card ${index + 1} of ${archiveCards.length}…`);
        try {
          const crop = await getFullImageCrop(card.imageData);
          const createdCard = await createCard.mutateAsync({
            data: {
              title: card.title,
              note: card.note,
              category: card.category,
              imageData: card.imageData,
              crop,
            },
          });
          imported += 1;
          if (!card.isVisible) {
            try {
              await updateCard.mutateAsync({
                id: createdCard.id,
                data: { title: createdCard.title, isVisible: false },
              });
            } catch {
              visibilityRestoreFailed += 1;
            }
          }
        } catch {
          failed += 1;
        }
      }

      if (imported > 0) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: getListCardsQueryKey() }),
          queryClient.invalidateQueries({ queryKey: getGetCardsSummaryQueryKey() }),
        ]);
      }
      const summary = failed === 0
        ? `Added ${imported} card${imported === 1 ? '' : 's'}. Existing cards were kept.`
        : `Added ${imported} card${imported === 1 ? '' : 's'}; ${failed} could not be imported. Existing cards were kept.`;
      setStatus(visibilityRestoreFailed > 0
        ? `${summary} Visibility could not be restored for ${visibilityRestoreFailed} card${visibilityRestoreFailed === 1 ? '' : 's'}.`
        : summary);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The export file could not be imported.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="mb-6 rounded-[20px] border border-[hsl(var(--border))] bg-[hsl(var(--card)/.75)] p-4 sm:p-5" aria-labelledby="card-archive-title">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px] bg-[hsl(var(--accent)/.2)] text-[hsl(var(--primary))]">
          <Download size={19} />
        </span>
        <div>
          <h2 id="card-archive-title" className="font-serif text-xl font-semibold">Import and export cards</h2>
          <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
            Export selected categories with their notes and images. Imports add cards without replacing existing ones.
          </p>
        </div>
      </div>

      <fieldset className="mt-5" disabled={busy !== null || isLoading}>
        <legend className="mb-2 font-mono text-[0.62rem] font-bold uppercase tracking-[0.14em] text-[hsl(var(--muted-foreground))]">
          Categories to export
        </legend>
        {categories.length === 0 ? (
          <p className="rounded-xl bg-[hsl(var(--background)/.6)] p-3 text-sm text-[hsl(var(--muted-foreground))]">
            Add cards before exporting a category.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 rounded-xl bg-[hsl(var(--background)/.6)] p-3 sm:grid-cols-2">
            {categories.map((category) => (
              <label key={category.key} className="flex min-h-10 items-center gap-3 rounded-lg px-2 text-sm">
                <input
                  type="checkbox"
                  checked={effectiveSelectedCategories.includes(category.key)}
                  onChange={() => toggleCategory(category.key)}
                  className="h-4 w-4 accent-[hsl(var(--primary))]"
                  data-testid={`checkbox-export-category-${category.key}`}
                />
                <span className="min-w-0 flex-1 truncate">{category.label}</span>
                <span className="font-mono text-xs text-[hsl(var(--muted-foreground))]">{category.count}</span>
              </label>
            ))}
          </div>
        )}
      </fieldset>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void exportSelected()}
          disabled={busy !== null || isLoading || effectiveSelectedCategories.length === 0}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-[hsl(var(--primary))] px-4 text-sm font-semibold text-[hsl(var(--primary-foreground))] disabled:opacity-50"
          data-testid="button-export-cards"
        >
          {busy === 'export' ? <LoaderCircle size={16} className="animate-spin" /> : <Download size={16} />}
          Export selected
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={busy !== null}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-[hsl(var(--border))] px-4 text-sm font-semibold disabled:opacity-50"
          data-testid="button-import-cards"
        >
          {busy === 'import' ? <LoaderCircle size={16} className="animate-spin" /> : <Upload size={16} />}
          Import cards
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          data-testid="input-import-cards"
          onChange={(event) => {
            const [file] = event.currentTarget.files ?? [];
            event.currentTarget.value = '';
            if (file) void importFile(file);
          }}
        />
      </div>

      {status && (
        <p className="mt-3 text-sm text-[hsl(var(--muted-foreground))]" role="status" aria-live="polite" data-testid="status-card-archive">
          {status}
        </p>
      )}
    </section>
  );
}
