import { z } from "zod";

export const CARD_FORMATS = ["story", "feed"] as const;
export type CardFormat = (typeof CARD_FORMATS)[number];

export const CARD_THEMES = [
  "oba_dark",
  "cyber_neon",
  "clean_light",
  "gold_podium",
] as const;
export type CardThemeId = (typeof CARD_THEMES)[number];

export const CARD_COMBO_MODES = ["most_used", "favorite", "none"] as const;
export type CardComboMode = (typeof CARD_COMBO_MODES)[number];

export const CARD_ACCENT_HEX_VALUES = [
  "#bd08f5",
  "#e96b00",
  "#edbd03",
  "#22d3ee",
  "#10b981",
  "#ef4444",
  "#3b82f6",
  "#ec4899",
] as const;
export type CardAccentHex = (typeof CARD_ACCENT_HEX_VALUES)[number];

export interface CardAccentSwatch {
  hex: CardAccentHex;
  lightTextHex: string;
  label: string;
}

export const CARD_ACCENT_SWATCHES: readonly CardAccentSwatch[] = [
  { hex: "#bd08f5", lightTextHex: "#9333ea", label: "Roxo OBA" },
  { hex: "#e96b00", lightTextHex: "#c2410c", label: "Laranja Fogo" },
  { hex: "#edbd03", lightTextHex: "#a16207", label: "Ouro Chama" },
  { hex: "#22d3ee", lightTextHex: "#0e7490", label: "Ciano Xtreme" },
  { hex: "#10b981", lightTextHex: "#047857", label: "Verde Arena" },
  { hex: "#ef4444", lightTextHex: "#b91c1c", label: "Vermelho Burst" },
  { hex: "#3b82f6", lightTextHex: "#1d4ed8", label: "Azul Elétrico" },
  { hex: "#ec4899", lightTextHex: "#be185d", label: "Magenta Neon" },
] as const;

export const CARD_CHARACTER_PALETTE_IDS = [
  "none",
  "kasane_teto",
  "hatsune_miku",
  "shadow",
  "sonic",
  "valkyrie_volt",
  "eva_01",
  "susie",
  "kris",
  "spamton",
] as const;
export type CardCharacterPaletteId =
  (typeof CARD_CHARACTER_PALETTE_IDS)[number];

export interface CardCharacterPaletteOption {
  id: CardCharacterPaletteId;
  label: string;
  shortDesc: string;
  swatches: readonly [string, string, string];
}

export const CARD_CHARACTER_PALETTE_OPTIONS: readonly CardCharacterPaletteOption[] =
  [
    {
      id: "none",
      label: "Padrão OBA",
      shortDesc: "Usa Tema + Cor de Destaque",
      swatches: ["#bd08f5", "#e96b00", "#edbd03"],
    },
    {
      id: "kasane_teto",
      label: "Kasane Teto",
      shortDesc: "Carmesim, Prata Militar & Dourado",
      swatches: ["#e11d48", "#cbd5e1", "#d4a74a"],
    },
    {
      id: "hatsune_miku",
      label: "Hatsune Miku",
      shortDesc: "Turquesa 01, Grafite & Magenta",
      swatches: ["#39c5bb", "#ec4899", "#242b33"],
    },
    {
      id: "shadow",
      label: "Shadow",
      shortDesc: "Obsidiana, Vermelho Caos & Ouro",
      swatches: ["#ef1c24", "#0c0c0e", "#facc15"],
    },
    {
      id: "sonic",
      label: "Sonic",
      shortDesc: "Azul Supersônico, Vermelho & Ouro",
      swatches: ["#2563eb", "#ef4444", "#facc15"],
    },
    {
      id: "valkyrie_volt",
      label: "ValkyrieVolt",
      shortDesc: "Branco Platina, Metal Gold & Azul",
      swatches: ["#f8fafc", "#eab308", "#0284c7"],
    },
    {
      id: "eva_01",
      label: "EVA-01",
      shortDesc: "Roxo Unidade-01, Verde Néon & Âmbar",
      swatches: ["#7c3aed", "#a3e635", "#f59e0b"],
    },
    {
      id: "susie",
      label: "Susie",
      shortDesc: "Magenta Dark World, Roxo & Ciano",
      swatches: ["#e859c0", "#7e22ce", "#2dd4bf"],
    },
    {
      id: "kris",
      label: "Kris",
      shortDesc: "Ciano Dark World, Índigo & Pink",
      swatches: ["#38f8e2", "#1e1b4b", "#ec4899"],
    },
    {
      id: "spamton",
      label: "Spamton",
      shortDesc: "Pink & Amarelo [[BIG SHOT]] + P&B",
      swatches: ["#f472b6", "#fde047", "#09090b"],
    },
  ] as const;

export interface CardThemeOption {
  id: CardThemeId;
  label: string;
  shortDesc: string;
  previewBg: string;
  previewBorder: string;
  previewDot: string;
}

export const CARD_THEME_OPTIONS: readonly CardThemeOption[] = [
  {
    id: "oba_dark",
    label: "OBA Oficial Dark",
    shortDesc: "Obsidiana & brilho da arena",
    previewBg: "linear-gradient(135deg, #090611 0%, #1a0d2e 100%)",
    previewBorder: "#bd08f5",
    previewDot: "#e96b00",
  },
  {
    id: "cyber_neon",
    label: "Arena Cyber Neon",
    shortDesc: "Alto contraste & linhas velozes",
    previewBg: "linear-gradient(135deg, #03040a 0%, #09152b 100%)",
    previewBorder: "#22d3ee",
    previewDot: "#38bdf8",
  },
  {
    id: "clean_light",
    label: "Clean Esportivo Light",
    shortDesc: "Visual claro & editorial",
    previewBg: "linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)",
    previewBorder: "#94a3b8",
    previewDot: "#0f172a",
  },
  {
    id: "gold_podium",
    label: "Gold Campeão",
    shortDesc: "Acabamento dourado premium",
    previewBg: "linear-gradient(135deg, #0d0904 0%, #2b1d08 100%)",
    previewBorder: "#eab308",
    previewDot: "#fde047",
  },
] as const;

export const CARD_COMBO_MODE_OPTIONS: ReadonlyArray<{
  id: CardComboMode;
  label: string;
}> = [
  { id: "most_used", label: "Mais Usado" },
  { id: "favorite", label: "Favorito" },
  { id: "none", label: "Ocultar" },
] as const;

const formatSchema = z.enum(CARD_FORMATS);
const themeSchema = z.enum(CARD_THEMES);
const accentColorSchema = z.enum(CARD_ACCENT_HEX_VALUES);
const characterPaletteSchema = z.enum(CARD_CHARACTER_PALETTE_IDS);
const comboModeSchema = z.enum(CARD_COMBO_MODES);
const booleanSchema = z.boolean();

export const cardPreferencesSchema = z.object({
  format: formatSchema,
  theme: themeSchema,
  accentColor: accentColorSchema,
  characterPalette: characterPaletteSchema,
  showRankingPoints: booleanSchema,
  showWinRate: booleanSchema,
  showPodiums: booleanSchema,
  showFinishes: booleanSchema,
  comboMode: comboModeSchema,
  showBio: booleanSchema,
});

export type BladerCardPreferences = z.infer<typeof cardPreferencesSchema>;

export const DEFAULT_CARD_PREFERENCES: BladerCardPreferences = {
  format: "story",
  theme: "oba_dark",
  accentColor: "#bd08f5",
  characterPalette: "none",
  showRankingPoints: true,
  showWinRate: true,
  showPodiums: true,
  showFinishes: true,
  comboMode: "most_used",
  showBio: true,
};

export function normalizeCardPreferences(raw: unknown): BladerCardPreferences {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_CARD_PREFERENCES };
  }

  const record = raw as Record<string, unknown>;

  const format = formatSchema.safeParse(record.format);
  const theme = themeSchema.safeParse(record.theme);
  const accentColor = accentColorSchema.safeParse(record.accentColor);
  const characterPalette = characterPaletteSchema.safeParse(
    record.characterPalette
  );
  const showRankingPoints = booleanSchema.safeParse(record.showRankingPoints);
  const showWinRate = booleanSchema.safeParse(record.showWinRate);
  const showPodiums = booleanSchema.safeParse(record.showPodiums);
  const showFinishes = booleanSchema.safeParse(record.showFinishes);
  const comboMode = comboModeSchema.safeParse(record.comboMode);
  const showBio = booleanSchema.safeParse(record.showBio);

  return {
    format: format.success ? format.data : DEFAULT_CARD_PREFERENCES.format,
    theme: theme.success ? theme.data : DEFAULT_CARD_PREFERENCES.theme,
    accentColor: accentColor.success
      ? accentColor.data
      : DEFAULT_CARD_PREFERENCES.accentColor,
    characterPalette: characterPalette.success
      ? characterPalette.data
      : DEFAULT_CARD_PREFERENCES.characterPalette,
    showRankingPoints: showRankingPoints.success
      ? showRankingPoints.data
      : DEFAULT_CARD_PREFERENCES.showRankingPoints,
    showWinRate: showWinRate.success
      ? showWinRate.data
      : DEFAULT_CARD_PREFERENCES.showWinRate,
    showPodiums: showPodiums.success
      ? showPodiums.data
      : DEFAULT_CARD_PREFERENCES.showPodiums,
    showFinishes: showFinishes.success
      ? showFinishes.data
      : DEFAULT_CARD_PREFERENCES.showFinishes,
    comboMode: comboMode.success
      ? comboMode.data
      : DEFAULT_CARD_PREFERENCES.comboMode,
    showBio: showBio.success ? showBio.data : DEFAULT_CARD_PREFERENCES.showBio,
  };
}
