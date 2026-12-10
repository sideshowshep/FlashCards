import { useLayoutEffect, useRef, useState } from 'react';
import { MusicalText } from '@/components/musical-text';

type FittedSingleLineTitleProps = {
  text: string;
  className?: string;
  maxFontSize: number;
  minFontSize: number;
  level?: 1 | 2 | 3;
  testId?: string;
};

export function FittedSingleLineTitle({
  text,
  className = '',
  maxFontSize,
  minFontSize,
  level = 2,
  testId,
}: FittedSingleLineTitleProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [fontSize, setFontSize] = useState(maxFontSize);

  useLayoutEffect(() => {
    const title = titleRef.current;
    if (!title) return;

    let active = true;
    const fitTitle = () => {
      const availableWidth = title.clientWidth;
      if (availableWidth < 1) return;

      title.style.whiteSpace = 'nowrap';
      title.style.overflow = 'visible';
      title.style.textOverflow = 'clip';
      let nextFontSize = maxFontSize;
      for (let attempt = 0; attempt < 12; attempt += 1) {
        title.style.fontSize = `${nextFontSize}px`;
        if (title.scrollWidth <= availableWidth || nextFontSize <= minFontSize) break;
        nextFontSize = Math.max(
          minFontSize,
          nextFontSize * (availableWidth / title.scrollWidth) * 0.98,
        );
      }
      title.style.fontSize = `${nextFontSize}px`;
      setFontSize(nextFontSize);
    };

    fitTitle();
    const frameId = typeof window === 'undefined'
      ? undefined
      : window.requestAnimationFrame(fitTitle);
    const observer = typeof ResizeObserver === 'undefined'
      ? undefined
      : new ResizeObserver(fitTitle);
    observer?.observe(title.parentElement ?? title);
    observer?.observe(title);
    const onFontsLoaded = () => {
      if (active) fitTitle();
    };
    document.fonts?.ready.then(onFontsLoaded);
    document.fonts?.addEventListener('loadingdone', onFontsLoaded);
    return () => {
      active = false;
      if (frameId !== undefined) window.cancelAnimationFrame(frameId);
      observer?.disconnect();
      document.fonts?.removeEventListener('loadingdone', onFontsLoaded);
    };
  }, [maxFontSize, minFontSize, text]);

  const Tag = level === 1 ? 'h1' : level === 3 ? 'h3' : 'h2';

  return (
    <Tag
      ref={titleRef}
      className={`${className} block min-w-0 overflow-visible whitespace-nowrap`}
      style={{ fontSize }}
      data-testid={testId}
    >
      <MusicalText text={text} variant="title" />
    </Tag>
  );
}