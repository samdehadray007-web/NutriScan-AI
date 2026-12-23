import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface NativeDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export const NativeDialog: React.FC<NativeDialogProps> = ({
  open,
  onClose,
  title,
  children,
  maxWidthClass = 'max-w-md',
}) => {
  const ref = useRef<HTMLDialogElement | null>(null);
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Fallback light dismiss for browsers without closedby="any"
  const handlePointerDown = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = ref.current;
    if (!dialog) return;
    const rect = dialog.getBoundingClientRect();
    pressedOutsideRef.current =
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = ref.current;
    if (!dialog || !pressedOutsideRef.current) return;
    const rect = dialog.getBoundingClientRect();
    const outside =
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom;
    if (outside) {
      onClose();
    }
    pressedOutsideRef.current = false;
  };

  const headingId = `dlg-title-${title.replace(/\W+/g, '-').toLowerCase()}`;

  return (
    <dialog
      ref={ref}
      aria-labelledby={headingId}
      onClose={() => {
        if (ref.current) ref.current.returnValue = '';
        onClose();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="fixed inset-0 m-auto items-end sm:items-center justify-center p-0 sm:p-4 bg-transparent open:flex"
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#131317] border border-zinc-800/90 text-zinc-50 shadow-2xl overflow-hidden`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800/80 shrink-0">
          <h2 id={headingId} className="text-base font-semibold tracking-tight text-zinc-100">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="min-w-[44px] min-h-[44px] -mr-2 rounded-full flex items-center justify-center text-zinc-300 hover:text-zinc-50 hover:bg-zinc-800/70 transition-colors cursor-pointer"
          >
            <span className="w-8 h-8 rounded-full flex items-center justify-center bg-zinc-800/80">
              <X className="w-4 h-4" />
            </span>
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4 pb-safe scroll-pb-24">{children}</div>
      </div>
    </dialog>
  );
};
