type MusicalTextProps = {
  text: string;
};

export function MusicalText({ text }: MusicalTextProps) {
  return text.split(/(♭)/g).map((part, index) => (
    part === '♭'
      ? <span key={index} className="musical-flat-symbol">{part}</span>
      : part
  ));
}
