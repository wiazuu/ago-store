const stripAccents = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "");

export const normalizeText = (value: string) =>
  stripAccents(value).toLowerCase().replace(/\s+/g, " ").trim();

export const slugify = (value: string) =>
  stripAccents(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);

export const digitsOnly = (value: string) => value.replace(/\D/g, "");
