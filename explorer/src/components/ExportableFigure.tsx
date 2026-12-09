import { useRef, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  filename: string;
  className?: string;
  /** Pixel density of the PNG export (default 3). */
  scale?: number;
  /** Hide the on-screen download control, for clean screenshots. */
  hideControls?: boolean;
}

function safeFilename(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function inlineComputedStyles(source: Element, clone: Element) {
  const style = window.getComputedStyle(source);
  const declarations: string[] = [];
  for (let index = 0; index < style.length; index += 1) {
    const property = style.item(index);
    declarations.push(`${property}:${style.getPropertyValue(property)};`);
  }
  clone.setAttribute('style', `${clone.getAttribute('style') ?? ''}${declarations.join('')}`);

  Array.from(source.children).forEach((child, index) => {
    const clonedChild = clone.children.item(index);
    if (clonedChild) inlineComputedStyles(child, clonedChild);
  });
}

function syncFormState(source: HTMLElement, clone: HTMLElement) {
  const sourceFields = source.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input, textarea, select');
  const clonedFields = clone.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input, textarea, select');
  sourceFields.forEach((field, index) => {
    const clonedField = clonedFields.item(index);
    if (!clonedField) return;
    clonedField.value = field.value;
    if (clonedField instanceof HTMLInputElement && field instanceof HTMLInputElement) {
      clonedField.checked = field.checked;
    }
    if (clonedField instanceof HTMLTextAreaElement) clonedField.textContent = field.value;
  });
}

function serializeFigure(element: HTMLElement) {
  const rect = element.getBoundingClientRect();
  const width = Math.max(1, Math.ceil(rect.width));
  const clone = element.cloneNode(true) as HTMLElement;
  syncFormState(element, clone);
  inlineComputedStyles(element, clone);
  clone.querySelectorAll<HTMLElement>('[data-export-expand]').forEach((expanded) => {
    expanded.style.setProperty('max-height', 'none', 'important');
    expanded.style.setProperty('height', 'auto', 'important');
    expanded.style.setProperty('overflow', 'visible', 'important');
  });
  clone.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');

  const measurement = clone.cloneNode(true) as HTMLElement;
  measurement.style.setProperty('position', 'fixed', 'important');
  measurement.style.setProperty('left', '-100000px', 'important');
  measurement.style.setProperty('top', '0', 'important');
  measurement.style.setProperty('width', `${width}px`, 'important');
  measurement.style.setProperty('height', 'auto', 'important');
  measurement.style.setProperty('visibility', 'hidden', 'important');
  document.body.appendChild(measurement);
  const height = Math.max(1, Math.ceil(Math.max(measurement.getBoundingClientRect().height, measurement.scrollHeight)));
  measurement.remove();

  const serialized = new XMLSerializer().serializeToString(clone);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><foreignObject width="100%" height="100%">${serialized}</foreignObject></svg>`;
  return { svg, width, height };
}

export default function ExportableFigure({ children, filename, className = '', scale = 3, hideControls = false }: Props) {
  const contentRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDetailsElement>(null);
  const base = safeFilename(filename) || 'hive-fl-figure';

  function closeMenu() {
    menuRef.current?.removeAttribute('open');
  }

  function downloadSvg() {
    if (!contentRef.current) return;
    const { svg } = serializeFigure(contentRef.current);
    downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${base}.svg`);
    closeMenu();
  }

  function downloadPng() {
    if (!contentRef.current) return;
    const { svg, width, height } = serializeFigure(contentRef.current);
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      const context = canvas.getContext('2d');
      if (!context) return;
      context.scale(scale, scale);
      context.drawImage(image, 0, 0, width, height);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (blob) downloadBlob(blob, `${base}.png`);
      }, 'image/png');
      closeMenu();
    };
    image.onerror = () => URL.revokeObjectURL(url);
    image.src = url;
  }

  return (
    <div className={className}>
      <div className={`relative z-20 mb-2 flex justify-end ${hideControls ? 'hidden' : ''}`}>
        <details ref={menuRef} className="relative">
          <summary
            className="export-download-summary flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-md border border-line bg-ink-900 text-mist transition hover:border-signal hover:text-paper"
            aria-label="Download chart or table"
            title="Download chart or table"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3v11" />
              <path d="m8 10 4 4 4-4" />
              <path d="M5 17v3h14v-3" />
            </svg>
          </summary>
          <div className="absolute right-0 top-10 z-30 min-w-28 overflow-hidden rounded-md border border-line bg-ink-800 p-1 shadow-panel">
            <button type="button" onClick={downloadPng} className="block w-full rounded px-3 py-2 text-left font-mono text-[9px] font-semibold uppercase tracking-wider text-mist transition hover:bg-ink-700 hover:text-paper">PNG</button>
            <button type="button" onClick={downloadSvg} className="block w-full rounded px-3 py-2 text-left font-mono text-[9px] font-semibold uppercase tracking-wider text-mist transition hover:bg-ink-700 hover:text-paper">SVG</button>
          </div>
        </details>
      </div>
      <div ref={contentRef} className="figure-export-surface">{children}</div>
    </div>
  );
}
