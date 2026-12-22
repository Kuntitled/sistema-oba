import { APP_URL, OBA_SOCIAL_LINKS } from "@/lib/constants";
import {
  canvasToPngBlob,
  loadObaLogoImage,
} from "@/lib/banlist-card-canvas";
import {
  drawCircularAvatar,
  traceRoundedRect,
  truncateCanvasText,
} from "@/lib/ranking-card-canvas";
import type { BladerStatsCardPayload } from "@/lib/services/blader-stats-card";
import {
  CARD_ACCENT_SWATCHES,
  CARD_CHARACTER_PALETTE_OPTIONS,
  type BladerCardPreferences,
  type CardAccentHex,
  type CardCharacterPaletteId,
  type CardFormat,
  type CardThemeId,
} from "@/lib/validations/card-preferences";
import type { BeySystem } from "@/types/domain";

export { canvasToPngBlob, loadObaLogoImage };

export interface SocialCardPreset {
  id: CardFormat;
  label: string;
  shortLabel: string;
  ratioLabel: string;
  width: number;
  height: number;
}

export const SOCIAL_CARD_PRESETS: Record<CardFormat, SocialCardPreset> = {
  story: {
    id: "story",
    label: "Story / Status (9:16)",
    shortLabel: "Story 9:16",
    ratioLabel: "9:16",
    width: 1080,
    height: 1920,
  },
  feed: {
    id: "feed",
    label: "Feed Instagram / X (4:5)",
    shortLabel: "Feed 4:5",
    ratioLabel: "4:5",
    width: 1080,
    height: 1350,
  },
} as const;

export const SOCIAL_CARD_FORMAT_ORDER: readonly CardFormat[] = [
  "story",
  "feed",
] as const;

export interface SocialCardRenderIdentity {
  id: string;
  nickname: string;
  name: string;
  city: string | null;
  avatarUrl: string | null;
  bio: string | null;
  favoriteAnime: string | null;
  favoriteCombo: {
    system: BeySystem | null;
    summaryText: string;
  } | null;
}

export interface BladerSocialCardRenderOptions {
  preferences: BladerCardPreferences;
  periodLabel: string;
  isCareer: boolean;
  blader: SocialCardRenderIdentity;
  stats: BladerStatsCardPayload["stats"];
  logoImage?: HTMLImageElement | null;
  avatarImage?: HTMLImageElement | null;
  platformUrl?: string;
}

const FONT_SANS =
  'Geist, "Geist Sans", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

const socialAvatarPromiseCache = new Map<
  string,
  Promise<HTMLImageElement | null>
>();

/**
 * Carrega o avatar via proxy same-origin (/api/bladers/[id]/avatar)
 * evitando taint de CORS ao exportar com canvas.toBlob().
 */
export function loadSocialCardAvatarImage(
  bladerId: string,
  avatarUrl: string | null | undefined
): Promise<HTMLImageElement | null> {
  if (typeof window === "undefined") {
    return Promise.resolve(null);
  }
  const cleanUrl = avatarUrl?.trim() ?? "";
  if (!cleanUrl || !bladerId) {
    return Promise.resolve(null);
  }

  const targetSrc = cleanUrl.startsWith("/")
    ? cleanUrl
    : `/api/bladers/${encodeURIComponent(bladerId)}/avatar?u=${encodeURIComponent(cleanUrl.slice(-32))}`;

  const cacheKey = `${bladerId}::${cleanUrl}`;
  const cached = socialAvatarPromiseCache.get(cacheKey);
  if (cached) return cached;

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => {
      socialAvatarPromiseCache.delete(cacheKey);
      resolve(null);
    };
    img.src = targetSrc;
  });

  socialAvatarPromiseCache.set(cacheKey, promise);
  return promise;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) {
    return `rgba(189, 8, 245, ${alpha})`;
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

interface ResolvedSocialCardPalette {
  isLight: boolean;
  styleVariant: CardThemeId;
  bgStops: [string, string, string];
  glowPrimary: { color: string; xFactor: number; yFactor: number };
  glowSecondary: { color: string; xFactor: number; yFactor: number };
  topBarStops: string[];
  topBarHardSplit: boolean;
  gridColor: string;
  surfaceBg: string;
  surfaceAltBg: string;
  surfaceBorder: string;
  surfaceHighlightBorder: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accentPrimary: string;
  accentText: string;
  accentSecondary: string;
  accentTertiary: string;
  accentSoftBg: string;
  accentBorder: string;
  trackBg: string;
  badgeTextOnAccent: string;
  characterTag: string | null;
}

function getSwatchLightText(accentColor: CardAccentHex): string {
  const swatch = CARD_ACCENT_SWATCHES.find((s) => s.hex === accentColor);
  return swatch?.lightTextHex ?? "#6d28d9";
}

function resolveCharacterPalette(
  characterPalette: Exclude<CardCharacterPaletteId, "none">,
  theme: CardThemeId
): ResolvedSocialCardPalette {
  const meta = CARD_CHARACTER_PALETTE_OPTIONS.find(
    (item) => item.id === characterPalette
  );
  const characterTag = meta ? meta.label.toUpperCase() : null;
  const isLightTheme = theme === "clean_light";
  const isGold = theme === "gold_podium";

  switch (characterPalette) {
    case "kasane_teto":
      return isLightTheme
        ? {
            isLight: true,
            styleVariant: theme,
            bgStops: ["#f4f3f7", "#e8e6ef", "#dcd8e6"],
            glowPrimary: { color: hexToRgba("#e11d48", 0.14), xFactor: 0.2, yFactor: 0.1 },
            glowSecondary: { color: hexToRgba("#d4a74a", 0.16), xFactor: 0.85, yFactor: 0.9 },
            topBarStops: ["#e11d48", "#d4a74a", "#3f3a47"],
            topBarHardSplit: false,
            gridColor: "rgba(31, 27, 36, 0.045)",
            surfaceBg: "rgba(255, 255, 255, 0.92)",
            surfaceAltBg: "rgba(226, 223, 234, 0.65)",
            surfaceBorder: "rgba(31, 27, 36, 0.13)",
            surfaceHighlightBorder: hexToRgba("#e11d48", 0.45),
            textPrimary: "#1f1b24",
            textSecondary: "#474150",
            textMuted: "#6c6577",
            accentPrimary: "#e11d48",
            accentText: "#be123c",
            accentSecondary: "#b08428",
            accentTertiary: "#475569",
            accentSoftBg: hexToRgba("#e11d48", 0.11),
            accentBorder: hexToRgba("#e11d48", 0.35),
            trackBg: "rgba(31, 27, 36, 0.1)",
            badgeTextOnAccent: "#ffffff",
            characterTag,
          }
        : {
            isLight: false,
            styleVariant: theme,
            bgStops: ["#120f14", "#211922", "#0b090d"],
            glowPrimary: { color: hexToRgba("#e11d48", 0.28), xFactor: 0.18, yFactor: 0.14 },
            glowSecondary: {
              color: hexToRgba(isGold ? "#eab308" : "#d4a74a", 0.2),
              xFactor: 0.84,
              yFactor: 0.86,
            },
            topBarStops: ["#e11d48", "#cbd5e1", "#d4a74a"],
            topBarHardSplit: false,
            gridColor: "rgba(203, 213, 225, 0.032)",
            surfaceBg: "rgba(30, 24, 34, 0.86)",
            surfaceAltBg: "rgba(18, 14, 21, 0.72)",
            surfaceBorder: "rgba(203, 213, 225, 0.14)",
            surfaceHighlightBorder: hexToRgba(isGold ? "#eab308" : "#e11d48", 0.62),
            textPrimary: "#f8fafc",
            textSecondary: "#e2e8f0",
            textMuted: "#a8a2b3",
            accentPrimary: "#e11d48",
            accentText: "#fb7185",
            accentSecondary: "#d4a74a",
            accentTertiary: "#cbd5e1",
            accentSoftBg: hexToRgba("#e11d48", 0.18),
            accentBorder: hexToRgba("#fb7185", 0.5),
            trackBg: "rgba(255, 255, 255, 0.1)",
            badgeTextOnAccent: "#ffffff",
            characterTag,
          };

    case "hatsune_miku":
      return isLightTheme
        ? {
            isLight: true,
            styleVariant: theme,
            bgStops: ["#f2fbfb", "#e3f6f5", "#d3eeec"],
            glowPrimary: { color: hexToRgba("#39c5bb", 0.2), xFactor: 0.22, yFactor: 0.12 },
            glowSecondary: { color: hexToRgba("#ec4899", 0.12), xFactor: 0.85, yFactor: 0.85 },
            topBarStops: ["#39c5bb", "#0d9488", "#ec4899"],
            topBarHardSplit: false,
            gridColor: "rgba(15, 118, 110, 0.055)",
            surfaceBg: "rgba(255, 255, 255, 0.94)",
            surfaceAltBg: "rgba(204, 240, 237, 0.6)",
            surfaceBorder: "rgba(15, 118, 110, 0.16)",
            surfaceHighlightBorder: hexToRgba("#0d9488", 0.45),
            textPrimary: "#102229",
            textSecondary: "#2c4c57",
            textMuted: "#547682",
            accentPrimary: "#0d9488",
            accentText: "#0f766e",
            accentSecondary: "#db2777",
            accentTertiary: "#242b33",
            accentSoftBg: hexToRgba("#39c5bb", 0.16),
            accentBorder: hexToRgba("#0f766e", 0.38),
            trackBg: "rgba(16, 34, 41, 0.1)",
            badgeTextOnAccent: "#ffffff",
            characterTag,
          }
        : {
            isLight: false,
            styleVariant: theme,
            bgStops: ["#0a1015", "#122029", "#070b0f"],
            glowPrimary: { color: hexToRgba("#39c5bb", 0.28), xFactor: 0.24, yFactor: 0.14 },
            glowSecondary: { color: hexToRgba("#ec4899", 0.18), xFactor: 0.86, yFactor: 0.84 },
            topBarStops: ["#39c5bb", "#f1f5f9", "#ec4899"],
            topBarHardSplit: false,
            gridColor: "rgba(57, 197, 187, 0.04)",
            surfaceBg: "rgba(15, 27, 36, 0.86)",
            surfaceAltBg: "rgba(9, 17, 23, 0.72)",
            surfaceBorder: "rgba(57, 197, 187, 0.2)",
            surfaceHighlightBorder: hexToRgba(isGold ? "#eab308" : "#39c5bb", 0.65),
            textPrimary: "#f1f5f9",
            textSecondary: "#d5e8ea",
            textMuted: "#8fb0b8",
            accentPrimary: "#39c5bb",
            accentText: "#5eead4",
            accentSecondary: "#ec4899",
            accentTertiary: "#f1f5f9",
            accentSoftBg: hexToRgba("#39c5bb", 0.16),
            accentBorder: hexToRgba("#39c5bb", 0.5),
            trackBg: "rgba(255, 255, 255, 0.1)",
            badgeTextOnAccent: "#06201f",
            characterTag,
          };

    case "shadow":
      return isLightTheme
        ? {
            isLight: true,
            styleVariant: theme,
            bgStops: ["#f8f8fa", "#ececf1", "#dfdfe7"],
            glowPrimary: { color: hexToRgba("#ef1c24", 0.13), xFactor: 0.2, yFactor: 0.1 },
            glowSecondary: { color: hexToRgba("#facc15", 0.16), xFactor: 0.86, yFactor: 0.86 },
            topBarStops: ["#09090b", "#ef1c24", "#eab308"],
            topBarHardSplit: false,
            gridColor: "rgba(9, 9, 11, 0.045)",
            surfaceBg: "rgba(255, 255, 255, 0.94)",
            surfaceAltBg: "rgba(228, 228, 231, 0.65)",
            surfaceBorder: "rgba(9, 9, 11, 0.15)",
            surfaceHighlightBorder: hexToRgba("#dc2626", 0.55),
            textPrimary: "#09090b",
            textSecondary: "#27272a",
            textMuted: "#52525b",
            accentPrimary: "#dc2626",
            accentText: "#b91c1c",
            accentSecondary: "#ca8a04",
            accentTertiary: "#18181b",
            accentSoftBg: hexToRgba("#dc2626", 0.1),
            accentBorder: hexToRgba("#dc2626", 0.4),
            trackBg: "rgba(9, 9, 11, 0.11)",
            badgeTextOnAccent: "#ffffff",
            characterTag,
          }
        : {
            isLight: false,
            styleVariant: theme,
            bgStops: ["#050507", "#140709", "#030304"],
            glowPrimary: { color: hexToRgba("#ef1c24", 0.3), xFactor: 0.22, yFactor: 0.15 },
            glowSecondary: { color: hexToRgba("#facc15", 0.18), xFactor: 0.86, yFactor: 0.85 },
            topBarStops: ["#ef1c24", "#facc15", "#fafafa"],
            topBarHardSplit: false,
            gridColor: "rgba(255, 255, 255, 0.025)",
            surfaceBg: "rgba(18, 12, 14, 0.88)",
            surfaceAltBg: "rgba(10, 8, 10, 0.78)",
            surfaceBorder: "rgba(239, 28, 36, 0.24)",
            surfaceHighlightBorder: hexToRgba(isGold ? "#facc15" : "#ef1c24", 0.7),
            textPrimary: "#fafafa",
            textSecondary: "#e4e4e7",
            textMuted: "#a1a1aa",
            accentPrimary: "#ef1c24",
            accentText: "#f87171",
            accentSecondary: "#facc15",
            accentTertiary: "#fafafa",
            accentSoftBg: hexToRgba("#ef1c24", 0.18),
            accentBorder: hexToRgba("#ef1c24", 0.55),
            trackBg: "rgba(255, 255, 255, 0.1)",
            badgeTextOnAccent: "#ffffff",
            characterTag,
          };

    case "sonic":
      return isLightTheme
        ? {
            isLight: true,
            styleVariant: theme,
            bgStops: ["#f0f6ff", "#e0edff", "#cfe2ff"],
            glowPrimary: { color: hexToRgba("#2563eb", 0.16), xFactor: 0.2, yFactor: 0.12 },
            glowSecondary: { color: hexToRgba("#ef4444", 0.12), xFactor: 0.84, yFactor: 0.88 },
            topBarStops: ["#2563eb", "#ffffff", "#ef4444"],
            topBarHardSplit: false,
            gridColor: "rgba(29, 78, 216, 0.055)",
            surfaceBg: "rgba(255, 255, 255, 0.94)",
            surfaceAltBg: "rgba(219, 234, 254, 0.65)",
            surfaceBorder: "rgba(37, 99, 235, 0.18)",
            surfaceHighlightBorder: hexToRgba("#1d4ed8", 0.5),
            textPrimary: "#0f172a",
            textSecondary: "#1e3a8a",
            textMuted: "#475569",
            accentPrimary: "#2563eb",
            accentText: "#1d4ed8",
            accentSecondary: "#dc2626",
            accentTertiary: "#ca8a04",
            accentSoftBg: hexToRgba("#2563eb", 0.11),
            accentBorder: hexToRgba("#1d4ed8", 0.4),
            trackBg: "rgba(15, 23, 42, 0.1)",
            badgeTextOnAccent: "#ffffff",
            characterTag,
          }
        : {
            isLight: false,
            styleVariant: theme,
            bgStops: ["#040c24", "#0a1e52", "#030817"],
            glowPrimary: { color: hexToRgba("#2563eb", 0.34), xFactor: 0.24, yFactor: 0.14 },
            glowSecondary: { color: hexToRgba("#ef4444", 0.22), xFactor: 0.85, yFactor: 0.86 },
            topBarStops: ["#2563eb", "#ffffff", "#ef4444"],
            topBarHardSplit: false,
            gridColor: "rgba(96, 165, 250, 0.04)",
            surfaceBg: "rgba(9, 22, 56, 0.85)",
            surfaceAltBg: "rgba(5, 13, 36, 0.72)",
            surfaceBorder: "rgba(96, 165, 250, 0.22)",
            surfaceHighlightBorder: hexToRgba(isGold ? "#facc15" : "#3b82f6", 0.68),
            textPrimary: "#f8fafc",
            textSecondary: "#dbeafe",
            textMuted: "#93c5fd",
            accentPrimary: "#2563eb",
            accentText: "#60a5fa",
            accentSecondary: "#ef4444",
            accentTertiary: "#facc15",
            accentSoftBg: hexToRgba("#2563eb", 0.22),
            accentBorder: hexToRgba("#60a5fa", 0.5),
            trackBg: "rgba(255, 255, 255, 0.12)",
            badgeTextOnAccent: "#ffffff",
            characterTag,
          };

    case "valkyrie_volt":
      // Canônico: branco platina + metal gold + azul Valkyrie.
      // Em Cyber Neon assume variante noturna elétrica de alto contraste.
      return theme === "cyber_neon"
        ? {
            isLight: false,
            styleVariant: theme,
            bgStops: ["#050d1d", "#0b1d3c", "#030812"],
            glowPrimary: { color: hexToRgba("#38bdf8", 0.28), xFactor: 0.24, yFactor: 0.14 },
            glowSecondary: { color: hexToRgba("#facc15", 0.22), xFactor: 0.82, yFactor: 0.85 },
            topBarStops: ["#f8fafc", "#38bdf8", "#facc15"],
            topBarHardSplit: false,
            gridColor: "rgba(56, 189, 248, 0.045)",
            surfaceBg: "rgba(10, 24, 48, 0.88)",
            surfaceAltBg: "rgba(6, 15, 32, 0.78)",
            surfaceBorder: "rgba(248, 250, 252, 0.2)",
            surfaceHighlightBorder: hexToRgba("#facc15", 0.68),
            textPrimary: "#f8fafc",
            textSecondary: "#e2e8f0",
            textMuted: "#94a3b8",
            accentPrimary: "#38bdf8",
            accentText: "#7dd3fc",
            accentSecondary: "#facc15",
            accentTertiary: "#f8fafc",
            accentSoftBg: hexToRgba("#38bdf8", 0.18),
            accentBorder: hexToRgba("#facc15", 0.55),
            trackBg: "rgba(255, 255, 255, 0.12)",
            badgeTextOnAccent: "#081222",
            characterTag,
          }
        : {
            isLight: true,
            styleVariant: isGold ? "gold_podium" : theme,
            bgStops: ["#f6f8fc", "#eaeff7", "#dce4f0"],
            glowPrimary: { color: hexToRgba("#0284c7", 0.16), xFactor: 0.22, yFactor: 0.12 },
            glowSecondary: { color: hexToRgba("#eab308", 0.22), xFactor: 0.84, yFactor: 0.86 },
            topBarStops: ["#0284c7", "#f8fafc", "#eab308"],
            topBarHardSplit: false,
            gridColor: "rgba(12, 25, 44, 0.042)",
            surfaceBg: "rgba(255, 255, 255, 0.94)",
            surfaceAltBg: "rgba(232, 239, 249, 0.7)",
            surfaceBorder: isGold
              ? hexToRgba("#d97706", 0.36)
              : "rgba(12, 25, 44, 0.13)",
            surfaceHighlightBorder: hexToRgba("#d97706", 0.58),
            textPrimary: "#0c192c",
            textSecondary: "#1e3a5f",
            textMuted: "#47607e",
            accentPrimary: "#0284c7",
            accentText: "#0369a1",
            accentSecondary: "#d97706",
            accentTertiary: "#06b6d4",
            accentSoftBg: hexToRgba("#0284c7", 0.11),
            accentBorder: hexToRgba("#d97706", 0.45),
            trackBg: "rgba(12, 25, 44, 0.1)",
            badgeTextOnAccent: "#ffffff",
            characterTag,
          };

    case "eva_01":
      return isLightTheme
        ? {
            isLight: true,
            styleVariant: theme,
            bgStops: ["#f5f3ff", "#ede9fe", "#ddd6fe"],
            glowPrimary: { color: hexToRgba("#7c3aed", 0.18), xFactor: 0.2, yFactor: 0.12 },
            glowSecondary: { color: hexToRgba("#84cc16", 0.16), xFactor: 0.85, yFactor: 0.85 },
            topBarStops: ["#7c3aed", "#84cc16", "#f59e0b"],
            topBarHardSplit: false,
            gridColor: "rgba(109, 40, 217, 0.055)",
            surfaceBg: "rgba(255, 255, 255, 0.93)",
            surfaceAltBg: "rgba(237, 233, 254, 0.65)",
            surfaceBorder: "rgba(109, 40, 217, 0.18)",
            surfaceHighlightBorder: hexToRgba("#6d28d9", 0.5),
            textPrimary: "#1e1038",
            textSecondary: "#432874",
            textMuted: "#67518f",
            accentPrimary: "#7c3aed",
            accentText: "#6d28d9",
            accentSecondary: "#4d7c0f",
            accentTertiary: "#d97706",
            accentSoftBg: hexToRgba("#7c3aed", 0.12),
            accentBorder: hexToRgba("#6d28d9", 0.4),
            trackBg: "rgba(30, 16, 56, 0.1)",
            badgeTextOnAccent: "#ffffff",
            characterTag,
          }
        : {
            isLight: false,
            styleVariant: theme,
            bgStops: ["#0b0616", "#1d0e3a", "#06040c"],
            glowPrimary: { color: hexToRgba("#8b5cf6", 0.34), xFactor: 0.24, yFactor: 0.14 },
            glowSecondary: { color: hexToRgba("#a3e635", 0.22), xFactor: 0.84, yFactor: 0.86 },
            topBarStops: ["#8b5cf6", "#a3e635", "#f59e0b"],
            topBarHardSplit: false,
            gridColor: "rgba(163, 230, 53, 0.036)",
            surfaceBg: "rgba(24, 13, 46, 0.87)",
            surfaceAltBg: "rgba(13, 7, 26, 0.74)",
            surfaceBorder: "rgba(163, 230, 53, 0.2)",
            surfaceHighlightBorder: hexToRgba(isGold ? "#f59e0b" : "#a3e635", 0.62),
            textPrimary: "#f5f3ff",
            textSecondary: "#e2daf8",
            textMuted: "#a898cc",
            accentPrimary: "#8b5cf6",
            accentText: "#a3e635",
            accentSecondary: "#a3e635",
            accentTertiary: "#f59e0b",
            accentSoftBg: hexToRgba("#a3e635", 0.14),
            accentBorder: hexToRgba("#a3e635", 0.5),
            trackBg: "rgba(255, 255, 255, 0.11)",
            badgeTextOnAccent: "#140929",
            characterTag,
          };

    case "susie":
      return isLightTheme
        ? {
            isLight: true,
            styleVariant: theme,
            bgStops: ["#fdf2f8", "#fae8ff", "#f3e8ff"],
            glowPrimary: { color: hexToRgba("#e859c0", 0.18), xFactor: 0.22, yFactor: 0.12 },
            glowSecondary: { color: hexToRgba("#2dd4bf", 0.15), xFactor: 0.84, yFactor: 0.86 },
            topBarStops: ["#e859c0", "#7e22ce", "#2dd4bf"],
            topBarHardSplit: false,
            gridColor: "rgba(126, 34, 206, 0.048)",
            surfaceBg: "rgba(255, 255, 255, 0.93)",
            surfaceAltBg: "rgba(250, 232, 255, 0.65)",
            surfaceBorder: "rgba(126, 34, 206, 0.16)",
            surfaceHighlightBorder: hexToRgba("#a21caf", 0.48),
            textPrimary: "#2e1040",
            textSecondary: "#5a2273",
            textMuted: "#7d4f92",
            accentPrimary: "#c026d3",
            accentText: "#a21caf",
            accentSecondary: "#0f766e",
            accentTertiary: "#d97706",
            accentSoftBg: hexToRgba("#e859c0", 0.14),
            accentBorder: hexToRgba("#a21caf", 0.38),
            trackBg: "rgba(46, 16, 64, 0.1)",
            badgeTextOnAccent: "#ffffff",
            characterTag,
          }
        : {
            isLight: false,
            styleVariant: theme,
            bgStops: ["#0e0417", "#230a36", "#08020e"],
            glowPrimary: { color: hexToRgba("#e859c0", 0.3), xFactor: 0.2, yFactor: 0.14 },
            glowSecondary: { color: hexToRgba("#2dd4bf", 0.2), xFactor: 0.85, yFactor: 0.85 },
            topBarStops: ["#e859c0", "#7e22ce", "#2dd4bf"],
            topBarHardSplit: false,
            gridColor: "rgba(232, 89, 192, 0.036)",
            surfaceBg: "rgba(29, 10, 44, 0.86)",
            surfaceAltBg: "rgba(16, 5, 26, 0.72)",
            surfaceBorder: "rgba(232, 89, 192, 0.22)",
            surfaceHighlightBorder: hexToRgba(isGold ? "#fbbf24" : "#2dd4bf", 0.62),
            textPrimary: "#fdf4ff",
            textSecondary: "#f0d4fb",
            textMuted: "#c096cf",
            accentPrimary: "#e859c0",
            accentText: "#f472b6",
            accentSecondary: "#2dd4bf",
            accentTertiary: "#fbbf24",
            accentSoftBg: hexToRgba("#e859c0", 0.18),
            accentBorder: hexToRgba("#f472b6", 0.5),
            trackBg: "rgba(255, 255, 255, 0.11)",
            badgeTextOnAccent: "#1f0524",
            characterTag,
          };

    case "kris":
      return isLightTheme
        ? {
            isLight: true,
            styleVariant: theme,
            bgStops: ["#f0fdfa", "#e0e7ff", "#dbeafe"],
            glowPrimary: { color: hexToRgba("#06b6d4", 0.18), xFactor: 0.2, yFactor: 0.12 },
            glowSecondary: { color: hexToRgba("#ec4899", 0.14), xFactor: 0.86, yFactor: 0.86 },
            topBarStops: ["#06b6d4", "#3730a3", "#ec4899"],
            topBarHardSplit: false,
            gridColor: "rgba(55, 48, 163, 0.05)",
            surfaceBg: "rgba(255, 255, 255, 0.94)",
            surfaceAltBg: "rgba(224, 231, 255, 0.65)",
            surfaceBorder: "rgba(55, 48, 163, 0.16)",
            surfaceHighlightBorder: hexToRgba("#0e7490", 0.5),
            textPrimary: "#131238",
            textSecondary: "#2e2b6b",
            textMuted: "#55528d",
            accentPrimary: "#0891b2",
            accentText: "#0e7490",
            accentSecondary: "#db2777",
            accentTertiary: "#3730a3",
            accentSoftBg: hexToRgba("#06b6d4", 0.14),
            accentBorder: hexToRgba("#0e7490", 0.38),
            trackBg: "rgba(19, 18, 56, 0.1)",
            badgeTextOnAccent: "#ffffff",
            characterTag,
          }
        : {
            isLight: false,
            styleVariant: theme,
            bgStops: ["#06081c", "#10173d", "#040512"],
            glowPrimary: { color: hexToRgba("#38f8e2", 0.26), xFactor: 0.22, yFactor: 0.14 },
            glowSecondary: { color: hexToRgba("#ec4899", 0.22), xFactor: 0.84, yFactor: 0.84 },
            topBarStops: ["#38f8e2", "#818cf8", "#ec4899"],
            topBarHardSplit: false,
            gridColor: "rgba(56, 248, 226, 0.036)",
            surfaceBg: "rgba(14, 20, 52, 0.87)",
            surfaceAltBg: "rgba(8, 11, 32, 0.75)",
            surfaceBorder: "rgba(129, 140, 248, 0.24)",
            surfaceHighlightBorder: hexToRgba(isGold ? "#facc15" : "#38f8e2", 0.65),
            textPrimary: "#f0fdfa",
            textSecondary: "#d5dcff",
            textMuted: "#929ee0",
            accentPrimary: "#38f8e2",
            accentText: "#5eead4",
            accentSecondary: "#ec4899",
            accentTertiary: "#818cf8",
            accentSoftBg: hexToRgba("#38f8e2", 0.15),
            accentBorder: hexToRgba("#38f8e2", 0.48),
            trackBg: "rgba(255, 255, 255, 0.11)",
            badgeTextOnAccent: "#061922",
            characterTag,
          };

    case "spamton":
      return isLightTheme
        ? {
            isLight: true,
            styleVariant: theme,
            bgStops: ["#ffffff", "#f4f4f5", "#e4e4e7"],
            glowPrimary: { color: hexToRgba("#f472b6", 0.2), xFactor: 0.14, yFactor: 0.14 },
            glowSecondary: { color: hexToRgba("#fde047", 0.24), xFactor: 0.86, yFactor: 0.14 },
            topBarStops: ["#f472b6", "#fde047"],
            topBarHardSplit: true,
            gridColor: "rgba(9, 9, 11, 0.055)",
            surfaceBg: "rgba(255, 255, 255, 0.98)",
            surfaceAltBg: "rgba(244, 244, 245, 0.9)",
            surfaceBorder: "rgba(9, 9, 11, 0.35)",
            surfaceHighlightBorder: "#09090b",
            textPrimary: "#09090b",
            textSecondary: "#27272a",
            textMuted: "#52525b",
            accentPrimary: "#ec4899",
            accentText: "#be185d",
            accentSecondary: "#ca8a04",
            accentTertiary: "#ef4444",
            accentSoftBg: hexToRgba("#f472b6", 0.18),
            accentBorder: "#09090b",
            trackBg: "rgba(9, 9, 11, 0.12)",
            badgeTextOnAccent: "#09090b",
            characterTag: "[[BIG SHOT]]",
          }
        : {
            isLight: false,
            styleVariant: theme,
            bgStops: ["#050507", "#0e0e13", "#030304"],
            glowPrimary: { color: hexToRgba("#f472b6", 0.28), xFactor: 0.12, yFactor: 0.18 },
            glowSecondary: { color: hexToRgba("#fde047", 0.24), xFactor: 0.88, yFactor: 0.18 },
            topBarStops: ["#f472b6", "#fde047"],
            topBarHardSplit: true,
            gridColor: "rgba(255, 255, 255, 0.032)",
            surfaceBg: "rgba(14, 14, 18, 0.92)",
            surfaceAltBg: "rgba(8, 8, 11, 0.85)",
            surfaceBorder: "rgba(255, 255, 255, 0.22)",
            surfaceHighlightBorder: hexToRgba("#fde047", 0.72),
            textPrimary: "#ffffff",
            textSecondary: "#f4f4f5",
            textMuted: "#a1a1aa",
            accentPrimary: "#f472b6",
            accentText: "#fde047",
            accentSecondary: "#fde047",
            accentTertiary: "#ef4444",
            accentSoftBg: hexToRgba("#f472b6", 0.2),
            accentBorder: hexToRgba("#fde047", 0.6),
            trackBg: "rgba(255, 255, 255, 0.14)",
            badgeTextOnAccent: "#09090b",
            characterTag: "[[BIG SHOT]]",
          };
  }
}

function resolveCardVisualPalette(
  theme: CardThemeId,
  accentColor: CardAccentHex,
  characterPalette: CardCharacterPaletteId
): ResolvedSocialCardPalette {
  if (characterPalette !== "none") {
    return resolveCharacterPalette(characterPalette, theme);
  }

  switch (theme) {
    case "cyber_neon":
      return {
        isLight: false,
        styleVariant: theme,
        bgStops: ["#03040a", "#070b19", "#020308"],
        glowPrimary: { color: hexToRgba(accentColor, 0.34), xFactor: 0.22, yFactor: 0.14 },
        glowSecondary: { color: hexToRgba("#22d3ee", 0.2), xFactor: 0.86, yFactor: 0.86 },
        topBarStops: [accentColor, "#22d3ee", accentColor],
        topBarHardSplit: false,
        gridColor: "rgba(34, 211, 238, 0.045)",
        surfaceBg: "rgba(8, 13, 28, 0.9)",
        surfaceAltBg: "rgba(4, 8, 18, 0.82)",
        surfaceBorder: hexToRgba(accentColor, 0.35),
        surfaceHighlightBorder: hexToRgba(accentColor, 0.78),
        textPrimary: "#f8fafc",
        textSecondary: "#e2e8f0",
        textMuted: "#94a3b8",
        accentPrimary: accentColor,
        accentText: accentColor === "#3b82f6" ? "#60a5fa" : accentColor,
        accentSecondary: "#22d3ee",
        accentTertiary: "#f8fafc",
        accentSoftBg: hexToRgba(accentColor, 0.2),
        accentBorder: hexToRgba(accentColor, 0.65),
        trackBg: "rgba(255, 255, 255, 0.12)",
        badgeTextOnAccent:
          accentColor === "#edbd03" || accentColor === "#22d3ee"
            ? "#09090b"
            : "#ffffff",
        characterTag: null,
      };

    case "clean_light":
      return {
        isLight: true,
        styleVariant: theme,
        bgStops: ["#f8fafc", "#f1f5f9", "#e2e8f0"],
        glowPrimary: { color: hexToRgba(accentColor, 0.12), xFactor: 0.18, yFactor: 0.1 },
        glowSecondary: { color: hexToRgba("#e96b00", 0.08), xFactor: 0.88, yFactor: 0.88 },
        topBarStops: [accentColor, "#e96b00", "#edbd03"],
        topBarHardSplit: false,
        gridColor: "rgba(15, 23, 42, 0.04)",
        surfaceBg: "rgba(255, 255, 255, 0.95)",
        surfaceAltBg: "rgba(241, 245, 249, 0.88)",
        surfaceBorder: "rgba(15, 23, 42, 0.12)",
        surfaceHighlightBorder: hexToRgba(accentColor, 0.5),
        textPrimary: "#0f172a",
        textSecondary: "#334155",
        textMuted: "#64748b",
        accentPrimary: accentColor,
        accentText: getSwatchLightText(accentColor),
        accentSecondary: "#e96b00",
        accentTertiary: "#0f172a",
        accentSoftBg: hexToRgba(accentColor, 0.11),
        accentBorder: hexToRgba(accentColor, 0.35),
        trackBg: "rgba(15, 23, 42, 0.09)",
        badgeTextOnAccent:
          accentColor === "#edbd03" || accentColor === "#22d3ee"
            ? "#09090b"
            : "#ffffff",
        characterTag: null,
      };

    case "gold_podium":
      return {
        isLight: false,
        styleVariant: theme,
        bgStops: ["#0d0904", "#1c1306", "#080503"],
        glowPrimary: { color: hexToRgba("#eab308", 0.28), xFactor: 0.5, yFactor: 0.12 },
        glowSecondary: { color: hexToRgba(accentColor, 0.18), xFactor: 0.84, yFactor: 0.88 },
        topBarStops: ["#b45309", "#fde047", "#eab308"],
        topBarHardSplit: false,
        gridColor: "rgba(234, 179, 8, 0.036)",
        surfaceBg: "rgba(30, 21, 10, 0.86)",
        surfaceAltBg: "rgba(18, 13, 6, 0.78)",
        surfaceBorder: "rgba(234, 179, 8, 0.26)",
        surfaceHighlightBorder: hexToRgba("#fde047", 0.72),
        textPrimary: "#fffbeb",
        textSecondary: "#fef3c7",
        textMuted: "#d6b97c",
        accentPrimary: "#eab308",
        accentText: "#fde047",
        accentSecondary: accentColor,
        accentTertiary: "#f59e0b",
        accentSoftBg: hexToRgba("#eab308", 0.16),
        accentBorder: hexToRgba("#eab308", 0.55),
        trackBg: "rgba(255, 251, 235, 0.12)",
        badgeTextOnAccent: "#181002",
        characterTag: null,
      };

    case "oba_dark":
    default:
      return {
        isLight: false,
        styleVariant: theme,
        bgStops: ["#090611", "#130923", "#07050c"],
        glowPrimary: { color: hexToRgba(accentColor, 0.26), xFactor: 0.28, yFactor: 0.14 },
        glowSecondary: { color: hexToRgba("#e96b00", 0.18), xFactor: 0.84, yFactor: 0.88 },
        topBarStops: [accentColor, "#e96b00", "#edbd03"],
        topBarHardSplit: false,
        gridColor: "rgba(255, 255, 255, 0.025)",
        surfaceBg: "rgba(22, 16, 36, 0.84)",
        surfaceAltBg: "rgba(13, 9, 24, 0.76)",
        surfaceBorder: "rgba(255, 255, 255, 0.1)",
        surfaceHighlightBorder: hexToRgba(accentColor, 0.6),
        textPrimary: "#f8fafc",
        textSecondary: "#e2e8f0",
        textMuted: "#a1a1aa",
        accentPrimary: accentColor,
        accentText: accentColor === "#3b82f6" ? "#60a5fa" : accentColor,
        accentSecondary: "#e96b00",
        accentTertiary: "#edbd03",
        accentSoftBg: hexToRgba(accentColor, 0.18),
        accentBorder: hexToRgba(accentColor, 0.52),
        trackBg: "rgba(255, 255, 255, 0.11)",
        badgeTextOnAccent:
          accentColor === "#edbd03" || accentColor === "#22d3ee"
            ? "#09090b"
            : "#ffffff",
        characterTag: null,
      };
  }
}

function drawTrophyIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const r = size * 0.42;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.85, cy - r * 0.8);
  ctx.lineTo(cx + r * 0.85, cy - r * 0.8);
  ctx.lineTo(cx + r * 0.65, cy + r * 0.05);
  ctx.quadraticCurveTo(cx, cy + r * 0.55, cx - r * 0.65, cy + r * 0.05);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx, cy + r * 0.35);
  ctx.lineTo(cx, cy + r * 0.85);
  ctx.moveTo(cx - r * 0.5, cy + r * 0.85);
  ctx.lineTo(cx + r * 0.5, cy + r * 0.85);
  ctx.stroke();
  ctx.restore();
}

function drawCornerBrackets(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  len: number,
  color: string,
  lineWidth = 3
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = "square";

  // Top-left
  ctx.beginPath();
  ctx.moveTo(x, y + len);
  ctx.lineTo(x, y);
  ctx.lineTo(x + len, y);
  ctx.stroke();

  // Top-right
  ctx.beginPath();
  ctx.moveTo(x + w - len, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + len);
  ctx.stroke();

  // Bottom-left
  ctx.beginPath();
  ctx.moveTo(x, y + h - len);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x + len, y + h);
  ctx.stroke();

  // Bottom-right
  ctx.beginPath();
  ctx.moveTo(x + w - len, y + h);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + w, y + h - len);
  ctx.stroke();

  ctx.restore();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = "";
  for (let i = 0; i < words.length; i += 1) {
    const candidate = current ? `${current} ${words[i]}` : words[i];
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }
    if (!current) {
      lines.push(truncateCanvasText(ctx, words[i], maxWidth));
    } else {
      lines.push(current);
      current = words[i];
    }
    if (lines.length === maxLines - 1) {
      const rest = [current, ...words.slice(i + 1)].filter(Boolean).join(" ");
      lines.push(truncateCanvasText(ctx, rest, maxWidth));
      return lines;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

function getSystemColors(system: BeySystem | null, isLight: boolean) {
  if (system === "BX" || system === "BXE") {
    return isLight
      ? { bg: "rgba(6, 182, 212, 0.14)", border: "rgba(14, 116, 144, 0.4)", text: "#0e7490" }
      : { bg: "rgba(34, 211, 238, 0.16)", border: "rgba(34, 211, 238, 0.48)", text: "#67e8f9" };
  }
  if (system === "UX" || system === "UXE") {
    return isLight
      ? { bg: "rgba(189, 8, 245, 0.12)", border: "rgba(147, 51, 234, 0.4)", text: "#7e22ce" }
      : { bg: "rgba(189, 8, 245, 0.22)", border: "rgba(189, 8, 245, 0.55)", text: "#e879f9" };
  }
  if (system === "CX" || system === "CXE") {
    return isLight
      ? { bg: "rgba(234, 88, 12, 0.12)", border: "rgba(194, 65, 12, 0.4)", text: "#c2410c" }
      : { bg: "rgba(233, 107, 0, 0.22)", border: "rgba(233, 107, 0, 0.55)", text: "#fdba74" };
  }
  return isLight
    ? { bg: "rgba(15, 23, 42, 0.08)", border: "rgba(15, 23, 42, 0.22)", text: "#334155" }
    : { bg: "rgba(255, 255, 255, 0.08)", border: "rgba(255, 255, 255, 0.24)", text: "#e2e8f0" };
}

function formatWinRate(val: number): string {
  const fixed = val.toFixed(1);
  return fixed.endsWith(".0") ? `${fixed.slice(0, -2)}%` : `${fixed}%`;
}

function extractCleanHost(url: string): string {
  const fallback = APP_URL.replace(/^https?:\/\//, "").replace(/\/+$/, "");
  if (!url) return fallback;
  try {
    return new URL(url).host;
  } catch {
    return url.replace(/^https?:\/\//, "").replace(/\/+$/, "") || fallback;
  }
}

export function buildBladerSocialCardFilename(
  nickname: string,
  periodLabel: string,
  format: CardFormat
): string {
  const sanitize = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");

  return `card-oba-${sanitize(nickname) || "blader"}-${sanitize(periodLabel) || "stats"}-${format}.png`;
}

export function buildBladerSocialShareCaption(params: {
  nickname: string;
  periodLabel: string;
  stats: BladerStatsCardPayload["stats"];
  preferences: BladerCardPreferences;
  favoriteCombo: SocialCardRenderIdentity["favoriteCombo"];
  originUrl: string;
}): string {
  const { nickname, periodLabel, stats, preferences, favoriteCombo, originUrl } =
    params;

  const lines: string[] = [
    `🌀 *${nickname} — Blader Card OBA (${periodLabel})*`,
    "",
  ];

  if (preferences.showRankingPoints) {
    const rankLabel = stats.position ? `#${stats.position}º • ` : "";
    lines.push(
      `🏆 ${rankLabel}${stats.totalPoints} pts (${stats.tournamentsPlayed} torneio(s))`
    );
  }
  if (preferences.showWinRate) {
    lines.push(
      `⚔️ Win Rate: ${formatWinRate(stats.winRate)} (${stats.wins}V - ${stats.losses}D)`
    );
  }
  if (preferences.showPodiums) {
    lines.push(
      `🥇 ${stats.podiums.first} • 🥈 ${stats.podiums.second} • 🥉 ${stats.podiums.third}`
    );
  }
  if (preferences.showFinishes && stats.finishes.total > 0) {
    lines.push(
      `💥 Finishes: ${stats.finishes.xtreme} Xtreme | ${stats.finishes.burst} Burst | ${stats.finishes.over} Over | ${stats.finishes.spin} Spin`
    );
  }

  if (preferences.comboMode === "most_used" && stats.mostUsedCombo) {
    const prefix = stats.mostUsedCombo.system
      ? `[${stats.mostUsedCombo.system}] `
      : "";
    lines.push(`🔥 Combo mais usado: ${prefix}${stats.mostUsedCombo.summaryText}`);
  } else if (preferences.comboMode === "favorite" && favoriteCombo) {
    const prefix = favoriteCombo.system ? `[${favoriteCombo.system}] ` : "";
    lines.push(`✨ Combo favorito: ${prefix}${favoriteCombo.summaryText}`);
  }

  lines.push("");
  lines.push(
    `${OBA_SOCIAL_LINKS.instagram.handle} • Organização de Beyblade do Amazonas`
  );
  lines.push(originUrl);

  return lines.join("\n");
}

function drawSurfacePanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  palette: ResolvedSocialCardPalette,
  highlighted = false
) {
  ctx.save();
  traceRoundedRect(ctx, x, y, w, h, radius);
  ctx.fillStyle = palette.surfaceBg;
  ctx.fill();
  ctx.strokeStyle = highlighted
    ? palette.surfaceHighlightBorder
    : palette.surfaceBorder;
  ctx.lineWidth = highlighted ? 2.2 : 1.5;
  ctx.stroke();

  if (palette.styleVariant === "cyber_neon" && highlighted) {
    drawCornerBrackets(
      ctx,
      x - 1,
      y - 1,
      w + 2,
      h + 2,
      20,
      palette.accentPrimary,
      3.5
    );
  }
  ctx.restore();
}

export function renderBladerSocialCardToCanvas(
  canvas: HTMLCanvasElement,
  options: BladerSocialCardRenderOptions
): void {
  const { preferences, periodLabel, isCareer, blader, stats } = options;
  const preset = SOCIAL_CARD_PRESETS[preferences.format];
  const W = preset.width;
  const H = preset.height;
  canvas.width = W;
  canvas.height = H;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const isStory = preferences.format === "story";
  const palette = resolveCardVisualPalette(
    preferences.theme,
    preferences.accentColor,
    preferences.characterPalette
  );

  const paddingX = 56;
  const contentW = W - paddingX * 2;

  // 1. Fundo base com gradiente
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, palette.bgStops[0]);
  bgGrad.addColorStop(0.5, palette.bgStops[1]);
  bgGrad.addColorStop(1, palette.bgStops[2]);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Brilhos radiais temáticos
  const primaryGlow = ctx.createRadialGradient(
    W * palette.glowPrimary.xFactor,
    H * palette.glowPrimary.yFactor,
    24,
    W * palette.glowPrimary.xFactor,
    H * palette.glowPrimary.yFactor,
    W * 0.78
  );
  primaryGlow.addColorStop(0, palette.glowPrimary.color);
  primaryGlow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = primaryGlow;
  ctx.fillRect(0, 0, W, H);

  const secondaryGlow = ctx.createRadialGradient(
    W * palette.glowSecondary.xFactor,
    H * palette.glowSecondary.yFactor,
    20,
    W * palette.glowSecondary.xFactor,
    H * palette.glowSecondary.yFactor,
    W * 0.72
  );
  secondaryGlow.addColorStop(0, palette.glowSecondary.color);
  secondaryGlow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = secondaryGlow;
  ctx.fillRect(0, 0, W, H);

  // Grid de textura sutil
  ctx.save();
  ctx.strokeStyle = palette.gridColor;
  ctx.lineWidth = 1;
  const gridStep = 72;
  for (let gx = 0; gx <= W; gx += gridStep) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, H);
    ctx.stroke();
  }
  for (let gy = 0; gy <= H; gy += gridStep) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(W, gy);
    ctx.stroke();
  }
  ctx.restore();

  // Efeitos extras por tema (linhas diagonais em Cyber Neon / brilho metálico em Gold Podium)
  if (palette.styleVariant === "cyber_neon") {
    ctx.save();
    ctx.strokeStyle = hexToRgba(palette.accentSecondary, 0.08);
    ctx.lineWidth = 2;
    for (let i = -H; i < W + H; i += 140) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i - H * 0.45, H);
      ctx.stroke();
    }
    ctx.restore();
  } else if (palette.styleVariant === "gold_podium") {
    ctx.save();
    const sheen = ctx.createLinearGradient(0, 0, W, H * 0.55);
    sheen.addColorStop(0, "rgba(253, 224, 71, 0)");
    sheen.addColorStop(0.45, "rgba(253, 224, 71, 0.08)");
    sheen.addColorStop(0.55, "rgba(253, 224, 71, 0.02)");
    sheen.addColorStop(1, "rgba(253, 224, 71, 0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  // Barra de assinatura no topo (suporta hard-split do Spamton Pink/Yellow)
  if (palette.topBarHardSplit && palette.topBarStops.length >= 2) {
    ctx.fillStyle = palette.topBarStops[0];
    ctx.fillRect(0, 0, W / 2, 10);
    ctx.fillStyle = palette.topBarStops[1];
    ctx.fillRect(W / 2, 0, W / 2, 10);
  } else {
    const topBarGrad = ctx.createLinearGradient(0, 0, W, 0);
    palette.topBarStops.forEach((stop, idx) => {
      const ratio =
        palette.topBarStops.length === 1
          ? 0
          : idx / (palette.topBarStops.length - 1);
      topBarGrad.addColorStop(ratio, stop);
    });
    ctx.fillStyle = topBarGrad;
    ctx.fillRect(0, 0, W, 10);
  }

  // 2. Cabeçalho oficial OBA
  const headerTop = isStory ? 58 : 42;
  const logoSize = isStory ? 84 : 70;
  const logoCx = paddingX + logoSize / 2;
  const logoCy = headerTop + logoSize / 2;

  drawCircularAvatar(
    ctx,
    logoCx,
    logoCy,
    logoSize / 2,
    options.logoImage ?? null,
    "OB",
    palette.accentPrimary,
    palette.surfaceAltBg,
    palette.accentText,
    3
  );

  const headerTextX = paddingX + logoSize + 20;
  const rightAreaX = W - paddingX;

  // Pill de período à direita
  ctx.save();
  const periodText = periodLabel.toUpperCase();
  ctx.font = `800 ${isStory ? 17 : 15}px ${FONT_SANS}`;
  const periodPillW = Math.min(340, ctx.measureText(periodText).width + 32);
  const periodPillH = isStory ? 38 : 34;
  const periodPillX = rightAreaX - periodPillW;
  const periodPillY = headerTop + (logoSize - periodPillH) / 2;

  traceRoundedRect(
    ctx,
    periodPillX,
    periodPillY,
    periodPillW,
    periodPillH,
    periodPillH / 2
  );
  ctx.fillStyle = palette.accentSoftBg;
  ctx.fill();
  ctx.strokeStyle = palette.accentBorder;
  ctx.lineWidth = 1.75;
  ctx.stroke();

  ctx.fillStyle = palette.accentText;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(
    truncateCanvasText(ctx, periodText, periodPillW - 22),
    periodPillX + periodPillW / 2,
    periodPillY + periodPillH / 2 + 1
  );
  ctx.restore();

  // Título do cabeçalho
  const headerMaxW = periodPillX - headerTextX - 16;
  ctx.save();
  ctx.textAlign = "left";
  ctx.fillStyle = palette.accentText;
  ctx.font = `900 ${isStory ? 16 : 14}px ${FONT_SANS}`;
  ctx.textBaseline = "top";
  const kicker = palette.characterTag
    ? `BLADER CARD • ${palette.characterTag}`
    : "BLADER CARD OFICIAL • OBA";
  ctx.fillText(
    truncateCanvasText(ctx, kicker, headerMaxW),
    headerTextX,
    headerTop + (isStory ? 16 : 12)
  );

  ctx.fillStyle = palette.textPrimary;
  ctx.font = `900 ${isStory ? 28 : 23}px ${FONT_SANS}`;
  ctx.fillText(
    truncateCanvasText(ctx, "Organização de Beyblade", headerMaxW),
    headerTextX,
    headerTop + (isStory ? 40 : 32)
  );
  ctx.restore();

  const footerH = isStory ? 96 : 74;
  const footerTop = H - footerH;
  const bodyTop = headerTop + logoSize + (isStory ? 34 : 24);

  // 3. Bloco de Identidade (Hero)
  const hasBio = Boolean(preferences.showBio && blader.bio?.trim());
  const hasAnime = Boolean(blader.favoriteAnime?.trim());
  const heroH = isStory
    ? hasBio
      ? 330
      : 274
    : hasBio
      ? 236
      : 196;

  drawSurfacePanel(ctx, paddingX, bodyTop, contentW, heroH, 26, palette, true);

  const heroPadX = isStory ? 34 : 28;
  const avatarR = isStory ? 84 : 66;
  const avatarCx = paddingX + heroPadX + avatarR;
  const avatarCy = hasBio
    ? bodyTop + (isStory ? 124 : 96)
    : bodyTop + heroH / 2;

  // Halo ao redor do avatar
  ctx.save();
  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarR + 8, 0, Math.PI * 2);
  ctx.strokeStyle = hexToRgba(palette.accentSecondary, 0.45);
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  drawCircularAvatar(
    ctx,
    avatarCx,
    avatarCy,
    avatarR,
    options.avatarImage ?? null,
    blader.nickname,
    palette.accentPrimary,
    palette.accentSoftBg,
    palette.accentText,
    5
  );

  // Badge de Posição no Ranking sobre o topo do card (se ativo e ranqueado)
  const infoX = avatarCx + avatarR + (isStory ? 32 : 24);
  const infoW = paddingX + contentW - heroPadX - infoX;

  ctx.save();
  let infoCursorY = hasBio
    ? bodyTop + (isStory ? 44 : 28)
    : bodyTop + (heroH - (isStory ? 136 : 112)) / 2;

  if (preferences.showRankingPoints && !isCareer && stats.position !== null) {
    const rankBadgeText =
      stats.position === 1
        ? "1º • LÍDER DA TEMPORADA"
        : stats.position <= 3
          ? `${stats.position}º • PÓDIO DA TEMPORADA`
          : `#${stats.position}º NO RANKING`;
    ctx.font = `900 ${isStory ? 15 : 13}px ${FONT_SANS}`;
    const rankW = Math.min(infoW, ctx.measureText(rankBadgeText).width + 26);
    const rankH = isStory ? 30 : 26;

    traceRoundedRect(ctx, infoX, infoCursorY, rankW, rankH, rankH / 2);
    ctx.fillStyle = palette.accentPrimary;
    ctx.fill();

    ctx.fillStyle = palette.badgeTextOnAccent;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      truncateCanvasText(ctx, rankBadgeText, rankW - 18),
      infoX + rankW / 2,
      infoCursorY + rankH / 2 + 1
    );
    infoCursorY += rankH + (isStory ? 14 : 10);
  } else if (preferences.showRankingPoints && isCareer) {
    const careerBadge = "CARREIRA GERAL OBA";
    ctx.font = `900 ${isStory ? 15 : 13}px ${FONT_SANS}`;
    const cw = Math.min(infoW, ctx.measureText(careerBadge).width + 26);
    const ch = isStory ? 30 : 26;
    traceRoundedRect(ctx, infoX, infoCursorY, cw, ch, ch / 2);
    ctx.fillStyle = palette.accentSoftBg;
    ctx.fill();
    ctx.strokeStyle = palette.accentBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = palette.accentText;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(careerBadge, infoX + cw / 2, infoCursorY + ch / 2 + 1);
    infoCursorY += ch + (isStory ? 14 : 10);
  }

  // Nickname grande
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const nickFontSize = isStory ? 54 : 42;
  ctx.font = `900 ${nickFontSize}px ${FONT_SANS}`;
  ctx.fillStyle = palette.textPrimary;
  ctx.fillText(
    truncateCanvasText(ctx, blader.nickname, infoW),
    infoX,
    infoCursorY
  );
  infoCursorY += nickFontSize + (isStory ? 10 : 6);

  // Nome + Cidade
  const subParts = [blader.name.trim(), blader.city?.trim() || null].filter(
    Boolean
  );
  ctx.font = `600 ${isStory ? 22 : 18}px ${FONT_SANS}`;
  ctx.fillStyle = palette.textSecondary;
  ctx.fillText(
    truncateCanvasText(ctx, subParts.join(" • "), infoW),
    infoX,
    infoCursorY
  );
  infoCursorY += isStory ? 34 : 26;

  // Anime Favorito discreto
  if (hasAnime && blader.favoriteAnime) {
    ctx.font = `700 ${isStory ? 17 : 14}px ${FONT_SANS}`;
    const animeText = `Anime: ${blader.favoriteAnime.trim()}`;
    ctx.fillStyle = palette.textMuted;
    ctx.fillText(
      truncateCanvasText(ctx, animeText, infoW),
      infoX,
      infoCursorY
    );
  }
  ctx.restore();

  // Bio curta (opcional)
  if (hasBio && blader.bio) {
    const bioBoxX = paddingX + heroPadX;
    const bioBoxW = contentW - heroPadX * 2;
    const bioBoxH = isStory ? 84 : 62;
    const bioBoxY = bodyTop + heroH - bioBoxH - (isStory ? 22 : 16);

    ctx.save();
    traceRoundedRect(ctx, bioBoxX, bioBoxY, bioBoxW, bioBoxH, 14);
    ctx.fillStyle = palette.surfaceAltBg;
    ctx.fill();
    ctx.strokeStyle = palette.surfaceBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Barra vertical de acento na citação
    traceRoundedRect(ctx, bioBoxX, bioBoxY + 10, 4, bioBoxH - 20, 2);
    ctx.fillStyle = palette.accentPrimary;
    ctx.fill();

    ctx.font = `italic 500 ${isStory ? 21 : 17}px ${FONT_SANS}`;
    ctx.fillStyle = palette.textSecondary;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const lines = wrapTextLines(
      ctx,
      `"${blader.bio.trim()}"`,
      bioBoxW - 36,
      2
    );
    const lineHeight = isStory ? 27 : 22;
    const totalTextH = lines.length * lineHeight;
    const startTextY = bioBoxY + bioBoxH / 2 - totalTextH / 2 + lineHeight / 2;
    lines.forEach((line, idx) => {
      ctx.fillText(line, bioBoxX + 20, startTextY + idx * lineHeight);
    });
    ctx.restore();
  }

  // 4. Blocos de Estatísticas Configuráveis (distribuição vertical dinâmica)
  type BlockKey = "top_row" | "podiums" | "finishes" | "combo";
  const activeBlocks: BlockKey[] = [];
  if (preferences.showRankingPoints || preferences.showWinRate) {
    activeBlocks.push("top_row");
  }
  if (preferences.showPodiums) {
    activeBlocks.push("podiums");
  }
  if (preferences.showFinishes) {
    activeBlocks.push("finishes");
  }
  if (preferences.comboMode !== "none") {
    activeBlocks.push("combo");
  }

  const blockAreaTop = bodyTop + heroH + (isStory ? 28 : 20);
  const blockAreaBottom = footerTop - (isStory ? 28 : 18);
  const availableH = Math.max(120, blockAreaBottom - blockAreaTop);
  const gap = isStory ? 24 : 16;

  // Pesos e tetos de altura por bloco para estética equilibrada em ambos formatos
  const baseHeights: Record<BlockKey, { ideal: number; min: number; max: number }> =
    isStory
      ? {
          top_row: { ideal: 290, min: 220, max: 330 },
          podiums: { ideal: 245, min: 190, max: 280 },
          finishes: { ideal: 345, min: 260, max: 380 },
          combo: { ideal: 210, min: 165, max: 240 },
        }
      : {
          top_row: { ideal: 205, min: 155, max: 240 },
          podiums: { ideal: 175, min: 135, max: 210 },
          finishes: { ideal: 255, min: 190, max: 295 },
          combo: { ideal: 155, min: 120, max: 185 },
        };

  if (activeBlocks.length === 0) {
    // Caso o Blader oculte todas as estatísticas, exibe selo minimalista
    const emptyH = Math.min(240, availableH);
    const emptyY = blockAreaTop + (availableH - emptyH) / 2;
    drawSurfacePanel(ctx, paddingX, emptyY, contentW, emptyH, 24, palette);
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = palette.textPrimary;
    ctx.font = `900 ${isStory ? 34 : 28}px ${FONT_SANS}`;
    ctx.fillText(
      "PERFIL OFICIAL OBA",
      W / 2,
      emptyY + emptyH / 2 - 18
    );
    ctx.fillStyle = palette.textMuted;
    ctx.font = `600 ${isStory ? 20 : 17}px ${FONT_SANS}`;
    ctx.fillText(
      "Ative os blocos ao lado para exibir suas estatísticas",
      W / 2,
      emptyY + emptyH / 2 + 24
    );
    ctx.restore();
  } else {
    const totalGap = gap * Math.max(0, activeBlocks.length - 1);
    const targetSum = activeBlocks.reduce(
      (sum, key) => sum + baseHeights[key].ideal,
      0
    );
    const usableH = Math.max(100, availableH - totalGap);
    const scale = usableH / targetSum;

    const computedHeights: number[] = activeBlocks.map((key) => {
      const cfg = baseHeights[key];
      return Math.round(
        Math.max(cfg.min, Math.min(cfg.max, cfg.ideal * scale))
      );
    });

    // Garante que a soma nunca ultrapasse usableH
    const currentSum = computedHeights.reduce((a, b) => a + b, 0);
    if (currentSum > usableH) {
      const shrinkRatio = usableH / currentSum;
      for (let i = 0; i < computedHeights.length; i += 1) {
        computedHeights[i] = Math.floor(computedHeights[i] * shrinkRatio);
      }
    }

    const totalRenderedH =
      computedHeights.reduce((a, b) => a + b, 0) + totalGap;
    let cursorY =
      blockAreaTop + Math.max(0, Math.floor((availableH - totalRenderedH) / 2));

    activeBlocks.forEach((key, blockIndex) => {
      const blockH = computedHeights[blockIndex];

      if (key === "top_row") {
        const showBoth =
          preferences.showRankingPoints && preferences.showWinRate;
        const cardGap = 20;
        const cardW = showBoth ? (contentW - cardGap) / 2 : contentW;

        if (preferences.showRankingPoints) {
          const x = paddingX;
          drawSurfacePanel(ctx, x, cursorY, cardW, blockH, 22, palette);

          const pad = isStory ? 28 : 22;
          ctx.save();
          ctx.textAlign = "left";
          ctx.textBaseline = "top";

          ctx.fillStyle = palette.textMuted;
          ctx.font = `800 ${isStory ? 17 : 14}px ${FONT_SANS}`;
          ctx.fillText(
            isCareer ? "PONTOS NA CARREIRA" : "RANKING & PONTOS",
            x + pad,
            cursorY + pad
          );

          // Destaque de pontos
          const mainValueFont = isStory ? 66 : 50;
          const midY = cursorY + blockH * 0.44;
          ctx.fillStyle = palette.accentText;
          ctx.font = `900 ${mainValueFont}px ${FONT_SANS}`;
          ctx.textBaseline = "middle";
          const ptsText = `${stats.totalPoints}`;
          ctx.fillText(ptsText, x + pad, midY);

          const ptsW = ctx.measureText(ptsText).width;
          ctx.fillStyle = palette.textMuted;
          ctx.font = `800 ${isStory ? 22 : 18}px ${FONT_SANS}`;
          ctx.fillText("PTS", x + pad + ptsW + 10, midY + (isStory ? 10 : 7));

          // Linha inferior com posição + torneios disputados
          const bottomY = cursorY + blockH - pad - (isStory ? 10 : 8);
          ctx.font = `700 ${isStory ? 20 : 16}px ${FONT_SANS}`;
          ctx.fillStyle = palette.textSecondary;
          const subLabel =
            !isCareer && stats.position !== null
              ? `#${stats.position}º lugar • ${stats.tournamentsPlayed} torneio(s)`
              : `${stats.tournamentsPlayed} torneio(s) disputado(s)`;
          ctx.fillText(
            truncateCanvasText(ctx, subLabel, cardW - pad * 2),
            x + pad,
            bottomY
          );

          // Barra sutil lateral de acento no topo do card
          traceRoundedRect(ctx, x + pad, cursorY, 72, 5, 2.5);
          ctx.fillStyle = palette.accentPrimary;
          ctx.fill();
          ctx.restore();
        }

        if (preferences.showWinRate) {
          const x = showBoth ? paddingX + cardW + cardGap : paddingX;
          drawSurfacePanel(ctx, x, cursorY, cardW, blockH, 22, palette);

          const pad = isStory ? 28 : 22;
          ctx.save();
          ctx.textAlign = "left";
          ctx.textBaseline = "top";

          ctx.fillStyle = palette.textMuted;
          ctx.font = `800 ${isStory ? 17 : 14}px ${FONT_SANS}`;
          ctx.fillText("WIN RATE & VITÓRIAS", x + pad, cursorY + pad);

          const mainValueFont = isStory ? 66 : 50;
          const midY = cursorY + blockH * 0.41;
          ctx.fillStyle = palette.textPrimary;
          ctx.font = `900 ${mainValueFont}px ${FONT_SANS}`;
          ctx.textBaseline = "middle";
          ctx.fillText(formatWinRate(stats.winRate), x + pad, midY);

          // Barra de progresso Win Rate
          const barX = x + pad;
          const barW = cardW - pad * 2;
          const barH = isStory ? 16 : 12;
          const barY = cursorY + blockH - pad - (isStory ? 50 : 38);

          traceRoundedRect(ctx, barX, barY, barW, barH, barH / 2);
          ctx.fillStyle = palette.trackBg;
          ctx.fill();

          const pct = Math.max(0, Math.min(1, stats.winRate / 100));
          if (pct > 0) {
            const fillW = Math.max(barH, barW * pct);
            const barGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
            barGrad.addColorStop(0, palette.accentPrimary);
            barGrad.addColorStop(1, palette.accentSecondary);
            traceRoundedRect(ctx, barX, barY, fillW, barH, barH / 2);
            ctx.fillStyle = barGrad;
            ctx.fill();
          }

          // V / D
          const bottomY = cursorY + blockH - pad - (isStory ? 10 : 8);
          ctx.font = `700 ${isStory ? 20 : 16}px ${FONT_SANS}`;
          ctx.fillStyle = palette.textSecondary;
          const recordText = `${stats.wins}V • ${stats.losses}D  (${stats.matchesPlayed} partidas)`;
          ctx.fillText(
            truncateCanvasText(ctx, recordText, barW),
            x + pad,
            bottomY
          );

          traceRoundedRect(ctx, x + pad, cursorY, 72, 5, 2.5);
          ctx.fillStyle = palette.accentSecondary;
          ctx.fill();
          ctx.restore();
        }
      } else if (key === "podiums") {
        drawSurfacePanel(ctx, paddingX, cursorY, contentW, blockH, 22, palette);
        const pad = isStory ? 28 : 22;

        ctx.save();
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillStyle = palette.textMuted;
        ctx.font = `800 ${isStory ? 17 : 14}px ${FONT_SANS}`;
        ctx.fillText("PÓDIOS CONQUISTADOS", paddingX + pad, cursorY + pad);

        ctx.textAlign = "right";
        ctx.fillStyle = palette.accentText;
        ctx.font = `800 ${isStory ? 17 : 14}px ${FONT_SANS}`;
        ctx.fillText(
          `${stats.podiums.total} no total`,
          paddingX + contentW - pad,
          cursorY + pad
        );
        ctx.restore();

        const innerTop = cursorY + pad + (isStory ? 38 : 30);
        const innerH = blockH - (innerTop - cursorY) - pad;
        const mGap = 16;
        const mW = (contentW - pad * 2 - mGap * 2) / 3;

        const medals = [
          {
            label: "1º OURO",
            count: stats.podiums.first,
            color: "#eab308",
            textColor: palette.isLight ? "#854d0e" : "#fde047",
            bg: palette.isLight ? "rgba(234, 179, 8, 0.14)" : "rgba(234, 179, 8, 0.12)",
            border: "rgba(234, 179, 8, 0.45)",
          },
          {
            label: "2º PRATA",
            count: stats.podiums.second,
            color: "#94a3b8",
            textColor: palette.isLight ? "#334155" : "#e2e8f0",
            bg: palette.isLight ? "rgba(148, 163, 184, 0.16)" : "rgba(148, 163, 184, 0.12)",
            border: "rgba(148, 163, 184, 0.42)",
          },
          {
            label: "3º BRONZE",
            count: stats.podiums.third,
            color: "#d97706",
            textColor: palette.isLight ? "#9a3412" : "#fdba74",
            bg: palette.isLight ? "rgba(217, 119, 6, 0.14)" : "rgba(217, 119, 6, 0.12)",
            border: "rgba(217, 119, 6, 0.42)",
          },
        ];

        medals.forEach((medal, idx) => {
          const mx = paddingX + pad + idx * (mW + mGap);
          ctx.save();
          traceRoundedRect(ctx, mx, innerTop, mW, innerH, 16);
          ctx.fillStyle = medal.bg;
          ctx.fill();
          ctx.strokeStyle = medal.border;
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // Medalha vetorial circular à esquerda
          const circleR = isStory ? 26 : 20;
          const circleCx = mx + (isStory ? 44 : 36);
          const circleCy = innerTop + innerH / 2;
          ctx.beginPath();
          ctx.arc(circleCx, circleCy, circleR, 0, Math.PI * 2);
          ctx.fillStyle = medal.color;
          ctx.fill();
          ctx.fillStyle = "#09090b";
          ctx.font = `900 ${isStory ? 22 : 17}px ${FONT_SANS}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(idx + 1), circleCx, circleCy + 1);

          // Quantidade + rótulo
          const tx = circleCx + circleR + 18;
          ctx.textAlign = "left";
          ctx.textBaseline = "bottom";
          ctx.fillStyle = palette.textPrimary;
          ctx.font = `900 ${isStory ? 46 : 36}px ${FONT_SANS}`;
          ctx.fillText(String(medal.count), tx, circleCy + (isStory ? 12 : 10));

          ctx.textBaseline = "top";
          ctx.fillStyle = medal.textColor;
          ctx.font = `800 ${isStory ? 15 : 12}px ${FONT_SANS}`;
          ctx.fillText(medal.label, tx, circleCy + (isStory ? 12 : 9));
          ctx.restore();
        });
      } else if (key === "finishes") {
        drawSurfacePanel(ctx, paddingX, cursorY, contentW, blockH, 22, palette);
        const pad = isStory ? 28 : 22;

        ctx.save();
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillStyle = palette.textMuted;
        ctx.font = `800 ${isStory ? 17 : 14}px ${FONT_SANS}`;
        ctx.fillText(
          "BREAKDOWN DE FINISHES APLICADOS",
          paddingX + pad,
          cursorY + pad
        );

        ctx.textAlign = "right";
        ctx.fillStyle = palette.accentText;
        ctx.font = `800 ${isStory ? 17 : 14}px ${FONT_SANS}`;
        ctx.fillText(
          `${stats.finishes.total} finishes`,
          paddingX + contentW - pad,
          cursorY + pad
        );
        ctx.restore();

        const innerTop = cursorY + pad + (isStory ? 40 : 30);
        const innerH = blockH - (innerTop - cursorY) - pad;
        const rowGap = isStory ? 14 : 10;
        const rowH = Math.floor((innerH - rowGap * 3) / 4);

        const maxFinishCount = Math.max(
          1,
          stats.finishes.xtreme,
          stats.finishes.burst,
          stats.finishes.over,
          stats.finishes.spin
        );

        const finishRows = [
          {
            label: "XTREME",
            pts: "+3",
            count: stats.finishes.xtreme,
            color: palette.accentPrimary,
          },
          {
            label: "BURST",
            pts: "+2",
            count: stats.finishes.burst,
            color: "#ef4444",
          },
          {
            label: "OVER",
            pts: "+2",
            count: stats.finishes.over,
            color: "#f97316",
          },
          {
            label: "SPIN",
            pts: "+1",
            count: stats.finishes.spin,
            color: palette.isLight ? "#0284c7" : "#38bdf8",
          },
        ];

        finishRows.forEach((item, idx) => {
          const ry = innerTop + idx * (rowH + rowGap);
          const rMidY = ry + rowH / 2;

          // Rótulo à esquerda
          ctx.save();
          ctx.fillStyle = palette.textPrimary;
          ctx.font = `900 ${isStory ? 20 : 16}px ${FONT_SANS}`;
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(item.label, paddingX + pad, rMidY + 1);

          // Pill de pontos (+3, +2, +1)
          const ptsX = paddingX + pad + (isStory ? 112 : 90);
          ctx.font = `800 ${isStory ? 14 : 12}px ${FONT_SANS}`;
          const ptsW = isStory ? 44 : 38;
          const ptsH = isStory ? 24 : 20;
          traceRoundedRect(ctx, ptsX, rMidY - ptsH / 2, ptsW, ptsH, ptsH / 2);
          ctx.fillStyle = hexToRgba(item.color, palette.isLight ? 0.14 : 0.22);
          ctx.fill();
          ctx.fillStyle =
            palette.isLight && item.color === "#f97316" ? "#c2410c" : item.color;
          ctx.textAlign = "center";
          ctx.fillText(item.pts, ptsX + ptsW / 2, rMidY + 0.5);

          // Barra proporcional
          const barX = ptsX + ptsW + 20;
          const countAreaW = isStory ? 96 : 80;
          const barW = paddingX + contentW - pad - countAreaW - barX;
          const barH = Math.min(isStory ? 22 : 16, Math.max(12, rowH * 0.48));
          const barY = rMidY - barH / 2;

          traceRoundedRect(ctx, barX, barY, barW, barH, barH / 2);
          ctx.fillStyle = palette.trackBg;
          ctx.fill();

          if (item.count > 0) {
            const fillRatio = item.count / maxFinishCount;
            const fillW = Math.max(barH, barW * fillRatio);
            traceRoundedRect(ctx, barX, barY, fillW, barH, barH / 2);
            ctx.fillStyle = item.color;
            ctx.fill();
          }

          // Quantidade à direita
          ctx.textAlign = "right";
          ctx.fillStyle = palette.textPrimary;
          ctx.font = `900 ${isStory ? 28 : 22}px ${FONT_SANS}`;
          ctx.fillText(
            String(item.count),
            paddingX + contentW - pad,
            rMidY + 1
          );
          ctx.restore();
        });
      } else if (key === "combo") {
        drawSurfacePanel(ctx, paddingX, cursorY, contentW, blockH, 22, palette);
        const pad = isStory ? 28 : 22;

        const isMostUsed = preferences.comboMode === "most_used";
        const combo = isMostUsed ? stats.mostUsedCombo : blader.favoriteCombo;
        const headerLabel = isMostUsed
          ? "COMBO MAIS USADO NO PERÍODO"
          : "COMBO FAVORITO DO BLADER";

        ctx.save();
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillStyle = palette.textMuted;
        ctx.font = `800 ${isStory ? 17 : 14}px ${FONT_SANS}`;
        ctx.fillText(headerLabel, paddingX + pad, cursorY + pad);

        if (isMostUsed && stats.mostUsedCombo) {
          ctx.textAlign = "right";
          ctx.fillStyle = palette.accentText;
          ctx.font = `800 ${isStory ? 17 : 14}px ${FONT_SANS}`;
          ctx.fillText(
            `${stats.mostUsedCombo.roundsUsed} round(s)`,
            paddingX + contentW - pad,
            cursorY + pad
          );
        }

        const contentMidY = cursorY + pad + (isStory ? 34 : 26) + (blockH - pad * 2 - (isStory ? 34 : 26)) / 2;

        if (combo && combo.summaryText) {
          let textX = paddingX + pad;
          if (combo.system) {
            const sysColors = getSystemColors(combo.system, palette.isLight);
            ctx.font = `900 ${isStory ? 20 : 16}px ${FONT_SANS}`;
            const sysW = ctx.measureText(combo.system).width + 28;
            const sysH = isStory ? 44 : 36;
            traceRoundedRect(
              ctx,
              textX,
              contentMidY - sysH / 2,
              sysW,
              sysH,
              10
            );
            ctx.fillStyle = sysColors.bg;
            ctx.fill();
            ctx.strokeStyle = sysColors.border;
            ctx.lineWidth = 1.75;
            ctx.stroke();

            ctx.fillStyle = sysColors.text;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(combo.system, textX + sysW / 2, contentMidY + 1);
            textX += sysW + 18;
          }

          const maxComboW = paddingX + contentW - pad - textX;
          ctx.fillStyle = palette.textPrimary;
          ctx.font = `900 ${isStory ? 32 : 25}px ${FONT_SANS}`;
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(
            truncateCanvasText(ctx, combo.summaryText, maxComboW),
            textX,
            contentMidY + 1
          );
        } else {
          ctx.fillStyle = palette.textMuted;
          ctx.font = `italic 600 ${isStory ? 22 : 18}px ${FONT_SANS}`;
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(
            isMostUsed
              ? "Ainda sem rounds com combo rastreado neste período."
              : "Nenhum combo favorito definido no perfil ainda.",
            paddingX + pad,
            contentMidY + 1
          );
        }
        ctx.restore();
      }

      cursorY += blockH + gap;
    });
  }

  // 5. Rodapé oficial OBA
  ctx.save();
  ctx.strokeStyle = palette.surfaceBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(paddingX, footerTop);
  ctx.lineTo(W - paddingX, footerTop);
  ctx.stroke();

  const footerMidY = footerTop + footerH / 2;
  drawTrophyIcon(ctx, paddingX + 14, footerMidY, 24, palette.accentSecondary);

  ctx.fillStyle = palette.textSecondary;
  ctx.font = `700 ${isStory ? 18 : 16}px ${FONT_SANS}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(
    "Organização de Beyblade do Amazonas (OBA)",
    paddingX + 38,
    footerMidY - (isStory ? 10 : 0)
  );

  if (isStory) {
    ctx.fillStyle = palette.textMuted;
    ctx.font = `600 15px ${FONT_SANS}`;
    ctx.fillText(OBA_SOCIAL_LINKS.instagram.handle, paddingX + 38, footerMidY + 13);
  }

  const hostLabel = extractCleanHost(options.platformUrl ?? APP_URL);
  ctx.fillStyle = palette.textMuted;
  ctx.font = `700 ${isStory ? 17 : 15}px ${FONT_SANS}`;
  ctx.textAlign = "right";
  ctx.fillText(hostLabel, W - paddingX, footerMidY + 1);
  ctx.restore();
}
