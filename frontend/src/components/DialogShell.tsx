import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

interface DialogShellProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: ReactNode;
}

/** Accessible native <dialog closedby="any"> shell with Safari backdrop fallback. */
export function DialogShell({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = "max-w-4xl",
  children,
}: DialogShellProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;

    const handleClose = () => onClose();
    dlg.addEventListener("close", handleClose);

    // Fallback for browsers without <dialog closedby="any"> (e.g. Safari)
    const handleBackdropClick = (event: MouseEvent) => {
      if ("closedBy" in HTMLDialogElement.prototype) return;
      if (event.target !== dlg) return;
      const rect = dlg.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) dlg.close();
    };
    dlg.addEventListener("click", handleBackdropClick);

    return () => {
      dlg.removeEventListener("close", handleClose);
      dlg.removeEventListener("click", handleBackdropClick);
    };
  }, [onClose]);

  return (
    <dialog
      ref={ref}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      className={`m-auto w-[calc(100%-2rem)] ${maxWidthClass} max-h-[90vh] overflow-hidden rounded-2xl border border-[#E3E1DA] bg-white p-0 text-[#14171F] shadow-2xl`}
    >
      <div className="flex items-start justify-between gap-4 border-b border-[#E3E1DA] bg-[#F8F7F4] px-6 py-4">
        <div className="min-w-0">
          <h2 id={titleId} className="font-serif text-xl font-bold text-[#14171F]">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-xs text-[#525866]">{subtitle}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => ref.current?.close()}
          aria-label="Close dialog"
          className="rounded-lg border border-[#E3E1DA] bg-white p-1.5 text-[#525866] hover:bg-[#EFECE4] hover:text-[#14171F]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="max-h-[calc(90vh-76px)] overflow-y-auto p-6">{children}</div>
    </dialog>
  );
}
