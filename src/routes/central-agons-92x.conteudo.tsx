import { createFileRoute } from "@tanstack/react-router";
import { ContentForm } from "@/components/admin/ContentForm";
import { TextAreaField } from "@/components/admin/fields";
import { PageHeader, Panel } from "@/components/admin/ui";

export const Route = createFileRoute("/central-agons-92x/conteudo")({ component: Content });

const pages = [
  ["about", "Sobre a loja", "/sobre", 20000],
  ["howItWorks", "Como funciona", "/sobre", 20000],
  ["deliveryArea", "Entregas e retiradas", "/entregas", 20000],
  ["privacy", "Política de privacidade", "/privacidade", 60000],
  ["terms", "Termos de uso", "/termos", 60000],
] as const;

function Content() {
  return (
    <>
      <PageHeader
        title="Conteúdo institucional"
        description="Uma página sem texto não aparece no rodapé da loja."
      />
      <ContentForm section="institutional">
        {(value, set) => (
          <div className="grid gap-6 xl:grid-cols-2">
            {pages.map(([key, label, url, maxLength]) => (
              <Panel
                key={key}
                title={label}
                actions={
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm font-bold text-primary-dark"
                  >
                    Ver página
                  </a>
                }
              >
                <TextAreaField
                  label="Texto"
                  name={key}
                  rows={12}
                  maxLength={maxLength}
                  hint="Deixe uma linha em branco entre os parágrafos."
                  value={value[key]}
                  onChange={(text) => set({ [key]: text })}
                />
              </Panel>
            ))}
          </div>
        )}
      </ContentForm>
    </>
  );
}
