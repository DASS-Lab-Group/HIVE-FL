import { useEffect, useState } from 'react';

/** Shows an image from public/images; renders nothing (no placeholder text) if the file fails to load. */
export default function PhotoSlot({ file, alt, className = '' }: { file: string; alt: string; className?: string }) {
  const [missing, setMissing] = useState(false);
  useEffect(() => setMissing(false), [file]);
  if (missing) return null;
  return (
    <img
      src={`${import.meta.env.BASE_URL}images/${file}`}
      alt={alt}
      decoding="async"
      onError={() => setMissing(true)}
      data-testid={`photo-${file.replace(/\.[a-z]+$/, '')}`}
      className={`block w-full rounded-lg border border-line bg-white object-contain ${className}`}
    />
  );
}
