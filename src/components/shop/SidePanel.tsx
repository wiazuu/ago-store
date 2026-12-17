import * as Dialog from "@radix-ui/react-dialog";
import { useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Painel lateral com foco preso, Esc e clique fora. Usado na sacola, no menu e nos filtros. */
export function SidePanel({
  open,
  onOpenChange,
  side,
  label,
  className,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  side: "left" | "right";
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const opener = useRef<Element | null>(null);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-charcoal/60 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          aria-describedby={undefined}
          // O painel abre por estado, sem botão próprio, então guardamos quem o abriu.
          onOpenAutoFocus={() => {
            opener.current = document.activeElement;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (opener.current instanceof HTMLElement) opener.current.focus();
          }}
          className={cn(
            "fixed inset-y-0 z-50 flex h-[100dvh] w-full max-w-md flex-col overflow-hidden bg-background shadow-2xl outline-none duration-200 data-[state=open]:animate-in",
            side === "left"
              ? "left-0 w-[92vw] rounded-r-[2rem] data-[state=open]:slide-in-from-left"
              : "right-0 data-[state=open]:slide-in-from-right",
            className,
          )}
        >
          <Dialog.Title className="sr-only">{label}</Dialog.Title>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
