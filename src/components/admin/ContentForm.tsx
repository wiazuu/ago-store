import { useState, type ReactNode } from "react";
import { ErrorMessage, FormErrors } from "@/components/admin/fields";
import { QueryState, same, SaveBar, useUnsavedWarning } from "@/components/admin/ui";
import type { SiteContent } from "@/data/types";
import { useAdminAction, useAdminQuery } from "@/lib/admin-client";

type Key = "home" | "institutional" | "appearance";

/** Formulário de um bloco de conteúdo da loja: carrega, edita, salva e publica. */
export function ContentForm<K extends Key>({
  section,
  children,
}: {
  section: K;
  children: (value: SiteContent[K], set: (changes: Partial<SiteContent[K]>) => void) => ReactNode;
}) {
  const query = useAdminQuery("content");
  return (
    <QueryState query={query}>
      {(content) => (
        <Editor section={section} saved={(content as SiteContent)[section]}>
          {children}
        </Editor>
      )}
    </QueryState>
  );
}

function Editor<K extends Key>({
  section,
  saved,
  children,
}: {
  section: K;
  saved: SiteContent[K];
  children: (value: SiteContent[K], set: (changes: Partial<SiteContent[K]>) => void) => ReactNode;
}) {
  const [base, setBase] = useState(saved);
  const [form, setForm] = useState(saved);
  const dirty = !same(form, base);
  // Outra pessoa salvou: acompanha, desde que não haja edição em andamento aqui.
  if (!dirty && !same(saved, base)) {
    setBase(saved);
    setForm(saved);
  }
  useUnsavedWarning(dirty);
  const save = useAdminAction(`content.${section}` as "content.home", {
    success: "Salvo e publicado na loja.",
  });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const sent = form;
        save.mutate(sent as never, { onSuccess: () => setBase(sent) });
      }}
    >
      <FormErrors error={save.error}>
        {children(form, (changes) => setForm((current) => ({ ...current, ...changes })))}
        <div className="mt-4">
          <ErrorMessage />
        </div>
        <SaveBar dirty={dirty} saving={save.isPending} onReset={() => setForm(base)} />
      </FormErrors>
    </form>
  );
}
