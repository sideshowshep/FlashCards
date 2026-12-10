type MusicalTextProps = {
  text: string;
  variant: 'title' | 'note';
};

export function MusicalText({ text, variant }: MusicalTextProps) {
  const displayText = variant === 'note'
    ? text.replace(/([A-Ga-g])\s+([♭♯])/g, '$1$2')
    : text;

  return displayText.split(/([♭♯])/g).map((part, index) => (
    part === '♭' || part === '♯'
      ? <span key={index} className={`musical-accidental-symbol musical-accidental-symbol--${variant}`}>{part}</span>
      : part
  ));
}
