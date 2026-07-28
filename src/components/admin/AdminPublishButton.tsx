import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, CloudUpload, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getAdminData, useAdminStore } from "@/store/admin-store";

type SaveStatus = "saved" | "dirty" | "saving" | "error";

export function AdminPublishButton({ enabled }: { enabled: boolean }) {
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [message, setMessage] = useState("Dados carregados do banco");
  const timeout = useRef<number | null>(null);
  const revision = useRef(0);
  const queue = useRef(Promise.resolve());

  const persistRevision = useCallback((targetRevision: number) => {
    const snapshot = getAdminData();
    queue.current = queue.current.then(async () => {
      setStatus("saving");
      setMessage("Salvando no PostgreSQL...");
      try {
        const response = await fetch("/api/admin-state", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            "x-csrf-token": sessionStorage.getItem("ago-admin-csrf") || "",
          },
          body: JSON.stringify({ data: snapshot }),
        });
        const payload = (await response.json()) as {
          error?: string;
          updatedAt?: string;
          version?: number;
        };
        if (!response.ok) throw new Error(payload.error || "Não foi possível salvar.");
        if (revision.current === targetRevision) {
          setStatus("saved");
          setMessage(`Salvo permanentemente no banco · versão ${payload.version ?? "atual"}`);
        }
      } catch (error) {
        if (revision.current === targetRevision) {
          setStatus("error");
          setMessage(error instanceof Error ? error.message : "Falha ao salvar no banco.");
        }
      }
    });
  }, []);

  const schedule = useCallback(() => {
    revision.current += 1;
    const targetRevision = revision.current;
    setStatus("dirty");
    setMessage("Alteração detectada · salvamento automático em instantes");
    if (timeout.current) window.clearTimeout(timeout.current);
    timeout.current = window.setTimeout(() => persistRevision(targetRevision), 250);
  }, [persistRevision]);

  const saveNow = useCallback(() => {
    revision.current += 1;
    const targetRevision = revision.current;
    if (timeout.current) window.clearTimeout(timeout.current);
    persistRevision(targetRevision);
  }, [persistRevision]);

  useEffect(() => {
    if (!enabled) return;
    const unsubscribe = useAdminStore.subscribe(schedule);
    return () => {
      unsubscribe();
      if (timeout.current) window.clearTimeout(timeout.current);
    };
  }, [enabled, schedule]);

  return (
    <div className="flex min-w-0 flex-col items-end gap-1">
      <Button
        onClick={saveNow}
        disabled={!enabled || status === "saving"}
        size="sm"
        variant={status === "saved" ? "outline" : "default"}
        className="gap-2"
      >
        {status === "saving" ? (
          <LoaderCircle className="h-4 w-4 animate-spin" />
        ) : status === "saved" ? (
          <CheckCircle2 className="h-4 w-4 text-secondary" />
        ) : status === "error" ? (
          <AlertCircle className="h-4 w-4" />
        ) : (
          <CloudUpload className="h-4 w-4" />
        )}
        {status === "saving"
          ? "Salvando"
          : status === "saved"
            ? "Salvo no banco"
            : status === "error"
              ? "Tentar novamente"
              : "Salvar agora"}
      </Button>
      <span
        className={`max-w-64 truncate text-[10px] ${
          status === "error" ? "text-destructive" : "text-muted-foreground"
        }`}
        title={message}
      >
        {message}
      </span>
    </div>
  );
}
