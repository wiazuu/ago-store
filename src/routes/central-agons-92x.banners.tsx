import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  NumberField,
  SelectField,
  SwitchField,
  TextAreaField,
  TextField,
} from "@/components/admin/fields";
import { ImageUploadField } from "@/components/admin/ImageUploadField";
import {
  Badge,
  ConfirmDialog,
  EmptyState,
  FormPanel,
  PageHeader,
  QueryState,
  same,
  type Confirmation,
} from "@/components/admin/ui";
import { ProductImage } from "@/components/shop/ProductImage";
import { Button } from "@/components/ui/button";
import {
  formatDate,
  todayKey,
  useAdminAction,
  useAdminQuery,
  type ActionInput,
} from "@/lib/admin-client";

export const Route = createFileRoute("/central-agons-92x/banners")({ component: Banners });

type Input = ActionInput<"banner.save">;
const places: { value: Input["location"]; label: string }[] = [
  { value: "home-hero", label: "Topo da página inicial" },
  { value: "home-mid", label: "Meio da página inicial" },
  { value: "category", label: "Página de produtos e categorias" },
];
const blank: Input = {
  location: "home-hero",
  title: "",
  subtitle: "",
  image: "",
  link: "/produtos",
  ctaText: "Ver produtos",
  startDate: "",
  endDate: "",
  active: true,
  order: 0,
};

function Banners() {
  const query = useAdminQuery("content");
  const [editing, setEditing] = useState<Input | null>(null);
  const [confirming, setConfirming] = useState<Confirmation | null>(null);
  const remove = useAdminAction("banner.delete", { success: "Banner excluído." });
  const today = todayKey();
  return (
    <>
      <PageHeader
        title="Banners e campanhas"
        description="Com datas de início e fim, a campanha entra e sai da loja sozinha."
      >
        <Button onClick={() => setEditing(blank)}>
          <Plus /> Novo banner
        </Button>
      </PageHeader>
      <QueryState query={query}>
        {({ banners }) =>
          banners.length === 0 ? (
            <EmptyState title="Nenhum banner ainda" />
          ) : (
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {banners.map((banner) => {
                const state = !banner.active
                  ? (["Desativado", "neutral"] as const)
                  : banner.endDate && banner.endDate < today
                    ? (["Encerrado", "neutral"] as const)
                    : banner.startDate && banner.startDate > today
                      ? (["Agendado", "warn"] as const)
                      : (["No ar", "good"] as const);
                return (
                  <li key={banner.id} className="overflow-hidden rounded-2xl bg-card brand-shadow">
                    <div className="aspect-[16/7] bg-muted">
                      <ProductImage src={banner.image} alt="" />
                    </div>
                    <div className="p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="font-display text-lg">{banner.title}</h2>
                        <Badge tone={state[1]}>{state[0]}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {places.find((item) => item.value === banner.location)?.label}
                        {(banner.startDate || banner.endDate) &&
                          ` · ${banner.startDate ? formatDate(banner.startDate) : "já"} a ${banner.endDate ? formatDate(banner.endDate) : "sem fim"}`}
                      </p>
                      <div className="mt-3 flex gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setEditing({ ...blank, ...banner })}
                        >
                          <Pencil /> Editar
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Excluir ${banner.title}`}
                          onClick={() =>
                            setConfirming({
                              title: `Excluir o banner ${banner.title}?`,
                              description: "Esta exclusão não pode ser desfeita.",
                              confirm: "Excluir banner",
                              destructive: true,
                              run: () => remove.mutate({ id: banner.id }),
                            })
                          }
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )
        }
      </QueryState>
      {editing && (
        <BannerForm key={editing.id ?? "novo"} initial={editing} onClose={() => setEditing(null)} />
      )}
      <ConfirmDialog value={confirming} onClose={() => setConfirming(null)} />
    </>
  );
}

function BannerForm({ initial, onClose }: { initial: Input; onClose: () => void }) {
  const [form, setForm] = useState(initial);
  const save = useAdminAction("banner.save", { success: "Banner publicado.", onDone: onClose });
  const set = (changes: Partial<Input>) => setForm((current) => ({ ...current, ...changes }));
  return (
    <FormPanel
      title={form.id ? "Editar banner" : "Novo banner"}
      dirty={!same(form, initial)}
      saving={save.isPending}
      error={save.error}
      onClose={onClose}
      onSubmit={() => save.mutate(form)}
    >
      <TextField
        label="Título"
        name="title"
        required
        maxLength={160}
        value={form.title}
        onChange={(title) => set({ title })}
      />
      <TextAreaField
        label="Subtítulo"
        name="subtitle"
        rows={2}
        maxLength={400}
        value={form.subtitle ?? ""}
        onChange={(subtitle) => set({ subtitle })}
      />
      <SelectField
        label="Onde aparece"
        name="location"
        value={form.location}
        options={places}
        onChange={(location) => set({ location })}
      />
      <ImageUploadField value={form.image ?? ""} onChange={(image) => set({ image })} />
      <div className="grid grid-cols-2 gap-4">
        <TextField
          label="Texto do botão"
          name="ctaText"
          maxLength={40}
          value={form.ctaText ?? ""}
          onChange={(ctaText) => set({ ctaText })}
        />
        <TextField
          label="Link"
          name="link"
          value={form.link ?? ""}
          onChange={(link) => set({ link })}
        />
        <TextField
          label="Começa em"
          name="startDate"
          type="date"
          value={form.startDate ?? ""}
          onChange={(startDate) => set({ startDate })}
        />
        <TextField
          label="Termina em"
          name="endDate"
          type="date"
          value={form.endDate ?? ""}
          onChange={(endDate) => set({ endDate })}
        />
      </div>
      <NumberField
        label="Ordem"
        name="order"
        value={form.order}
        onChange={(value) => set({ order: value ?? 0 })}
      />
      <SwitchField label="Ativo" checked={form.active} onChange={(active) => set({ active })} />
    </FormPanel>
  );
}
