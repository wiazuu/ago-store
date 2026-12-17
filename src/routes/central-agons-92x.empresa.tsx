import { createFileRoute } from "@tanstack/react-router";
import { ContentForm } from "@/components/admin/ContentForm";
import { TextAreaField, TextField } from "@/components/admin/fields";
import { PageHeader, Panel } from "@/components/admin/ui";

export const Route = createFileRoute("/central-agons-92x/empresa")({ component: Company });

function Company() {
  return (
    <>
      <PageHeader
        title="Empresa, contato e pagamento"
        description="Aparece no rodapé, nas páginas de ajuda e nos e-mails."
      />
      <ContentForm section="institutional">
        {(value, set) => (
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <Panel title="Atendimento">
              <div className="space-y-4">
                {(
                  [
                    ["phone", "Telefone", "(92) 3000-0000", 40],
                    ["whatsapp", "WhatsApp", "(92) 90000-0000", 40],
                    ["email", "E-mail", "contato@exemplo.com.br", 160],
                    ["hours", "Horário", "Segunda a sábado, 9h às 18h", 160],
                  ] as const
                ).map(([key, label, placeholder, maxLength]) => (
                  <TextField
                    key={key}
                    label={label}
                    name={`support.${key}`}
                    placeholder={placeholder}
                    maxLength={maxLength}
                    value={value.support[key]}
                    onChange={(text) => set({ support: { ...value.support, [key]: text } })}
                  />
                ))}
              </div>
            </Panel>
            <Panel title="Redes sociais" description="Cole o endereço completo do perfil.">
              <div className="space-y-4">
                {(
                  [
                    ["instagram", "Instagram"],
                    ["facebook", "Facebook"],
                    ["tiktok", "TikTok"],
                    ["youtube", "YouTube"],
                  ] as const
                ).map(([key, label]) => (
                  <TextField
                    key={key}
                    label={label}
                    name={`socials.${key}`}
                    placeholder="https://"
                    value={value.socials[key]}
                    onChange={(text) => set({ socials: { ...value.socials, [key]: text } })}
                  />
                ))}
              </div>
            </Panel>
            <Panel
              title="Formas de pagamento"
              className="lg:col-span-2"
              description="Texto informativo. Cartão, Pix e outros meios são ligados na conta da Stripe, que também cuida da cobrança."
            >
              <TextAreaField
                label="O que mostrar ao cliente"
                name="paymentMethods"
                maxLength={2000}
                value={value.paymentMethods}
                onChange={(paymentMethods) => set({ paymentMethods })}
              />
            </Panel>
          </div>
        )}
      </ContentForm>
    </>
  );
}
