import { createFileRoute } from "@tanstack/react-router";
import { ContentForm } from "@/components/admin/ContentForm";
import { SelectField, TextField } from "@/components/admin/fields";
import { ImageUploadField } from "@/components/admin/ImageUploadField";
import { PageHeader, Panel } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { appearance as defaults } from "@/data/defaults";

export const Route = createFileRoute("/central-agons-92x/aparencia")({ component: Appearance });

const colors = [
  ["primary", "Cor principal"],
  ["secondary", "Cor secundária"],
  ["background", "Fundo"],
  ["buttonColor", "Botões"],
] as const;

function Appearance() {
  return (
    <>
      <PageHeader title="Aparência" description="Vale para a loja inteira assim que você salvar." />
      <ContentForm section="appearance">
        {(app, set) => (
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <Panel title="Marca">
              <div className="space-y-4">
                <TextField
                  label="Nome da marca"
                  name="brandName"
                  maxLength={60}
                  value={app.brandName}
                  onChange={(brandName) => set({ brandName })}
                />
                <TextField
                  label="Slogan"
                  name="slogan"
                  maxLength={160}
                  value={app.slogan}
                  onChange={(slogan) => set({ slogan })}
                />
                <TextField
                  label="Logo em texto"
                  name="logoText"
                  hint="Usada quando não há imagem de logo."
                  maxLength={60}
                  value={app.logoText}
                  onChange={(logoText) => set({ logoText })}
                />
                <ImageUploadField
                  label="Logo em imagem"
                  maxDimension={1000}
                  value={app.logoUrl ?? ""}
                  onChange={(logoUrl) => set({ logoUrl })}
                />
                <ImageUploadField
                  label="Ícone da aba do navegador"
                  maxDimension={512}
                  value={app.faviconUrl ?? ""}
                  onChange={(faviconUrl) => set({ faviconUrl })}
                />
              </div>
            </Panel>
            <div className="space-y-6">
              <Panel title="Cores">
                <div className="space-y-4">
                  {colors.map(([key, label]) => {
                    const hex = /^#[0-9a-f]{6}$/i.test(app[key]);
                    return (
                      <div key={key} className="flex items-end gap-3">
                        <TextField
                          className="flex-1"
                          label={label}
                          name={key}
                          maxLength={80}
                          value={app[key]}
                          onChange={(value) => set({ [key]: value })}
                        />
                        <input
                          type="color"
                          aria-label={`Escolher ${label.toLowerCase()}`}
                          value={hex ? app[key] : "#000000"}
                          onChange={(event) => set({ [key]: event.target.value })}
                          className="h-11 w-14 cursor-pointer rounded-xl border bg-card p-1"
                        />
                      </div>
                    );
                  })}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      set({
                        primary: defaults.primary,
                        secondary: defaults.secondary,
                        background: defaults.background,
                        buttonColor: defaults.buttonColor,
                      })
                    }
                  >
                    Usar as cores originais da Agô
                  </Button>
                </div>
              </Panel>
              <Panel title="Letras e cantos">
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField
                    label="Fonte dos títulos"
                    name="fontDisplay"
                    hint="A loja já carrega Nunito Sans e Manrope."
                    value={app.fontDisplay}
                    onChange={(fontDisplay) => set({ fontDisplay })}
                  />
                  <TextField
                    label="Fonte dos textos"
                    name="fontSans"
                    value={app.fontSans}
                    onChange={(fontSans) => set({ fontSans })}
                  />
                  <TextField
                    label="Arredondamento (rem)"
                    name="radius"
                    maxLength={8}
                    value={app.radius}
                    onChange={(radius) => set({ radius: radius.replace(",", ".") })}
                  />
                  <SelectField
                    label="Formato dos botões"
                    name="buttonStyle"
                    value={app.buttonStyle}
                    options={[
                      { value: "pill", label: "Cápsula" },
                      { value: "rounded", label: "Arredondado" },
                      { value: "square", label: "Reto" },
                    ]}
                    onChange={(buttonStyle) => set({ buttonStyle })}
                  />
                </div>
              </Panel>
            </div>
          </div>
        )}
      </ContentForm>
    </>
  );
}
