import { createContext, useContext, useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';

interface ModalCtl { onClose: () => void; closeRef: RefObject<HTMLButtonElement> }
const ModalContext = createContext<ModalCtl | null>(null);
/** Lets content rendered in a `bare` Modal place the Close button in its own header row. */
export const useModalControls = () => useContext(ModalContext);

/** Centered dialog: portal to body, Esc / backdrop / [✕ Close] dismiss, page scroll locked while open. */
export default function Modal({ open, onClose, title, children, bare = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; bare?: boolean }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; previous?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-8" data-testid="modal-root">
      <div className="absolute inset-0 bg-black/55" onClick={onClose} aria-hidden="true" />
      <div role="dialog" aria-modal="true" aria-label={title} className="relative flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-line bg-ink-800 shadow-2xl" data-testid="modal-dialog">
        {!bare && (
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
            <h2 className="font-display text-lg text-paper">{title}</h2>
            <button ref={closeRef} type="button" onClick={onClose} data-testid="modal-close" className="rounded-md border border-line px-3 py-1.5 text-xs font-semibold text-paper transition hover:border-signal">✕ Close</button>
          </div>
        )}
        <ModalContext.Provider value={{ onClose, closeRef }}>
          <div className={`overflow-y-auto ${bare ? 'p-3 sm:p-4' : 'p-5'}`}>{children}</div>
        </ModalContext.Provider>
      </div>
    </div>,
    document.body,
  );
}
