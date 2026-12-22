"use client";

import * as React from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Loader2,
  MessageSquareText,
  Palette,
  RefreshCw,
  Save,
  Share2,
  Sparkles,
  Swords,
  Trophy,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast-provider";
import { APP_URL } from "@/lib/constants";
import {
  buildBladerSocialCardFilename,
  buildBladerSocialShareCaption,
  canvasToPngBlob,
  loadObaLogoImage,
  loadSocialCardAvatarImage,
  renderBladerSocialCardToCanvas,
  SOCIAL_CARD_FORMAT_ORDER,
  SOCIAL_CARD_PRESETS,
  type SocialCardRenderIdentity,
} from "@/lib/canvas/blader-social-card";
import type { BladerStatsCardPayload } from "@/lib/services/blader-stats-card";
import { updateCardPreferencesAction } from "@/app/meu-painel/actions";
import {
  CARD_ACCENT_SWATCHES,
  CARD_CHARACTER_PALETTE_OPTIONS,
  CARD_COMBO_MODE_OPTIONS,
  CARD_THEME_OPTIONS,
  type BladerCardPreferences,
  type CardAccentHex,
  type CardCharacterPaletteId,
  type CardComboMode,
  type CardFormat,
  type CardThemeId,
} from "@/lib/validations/card-preferences";

type PeriodMode = "active" | "all";

interface BladerSocialCardClientProps {
  bladerId: string;
  initialPreferences: BladerCardPreferences;
  liveIdentity: Omit<SocialCardRenderIdentity, "id">;
  fallbackSeasonLabel?: string | null;
}

function emptySubscribe() {
  return () => {};
}

function getCanNativeShare(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function"
  );
}

function getClientOrigin(): string {
  if (typeof window === "undefined") return APP_URL.replace(/\/+$/, "");
  return window.location.origin.replace(/\/+$/, "");
}

function getServerOrigin(): string {
  return APP_URL.replace(/\/+$/, "");
}

const EMPTY_STATS: BladerStatsCardPayload["stats"] = {
  position: null,
  totalRankedInSeason: null,
  totalPoints: 0,
  tournamentsPlayed: 0,
  wins: 0,
  losses: 0,
  matchesPlayed: 0,
  winRate: 0,
  podiums: { first: 0, second: 0, third: 0, total: 0 },
  finishes: { xtreme: 0, burst: 0, over: 0, spin: 0, total: 0 },
  mostUsedCombo: null,
};

function arePrefsEqual(
  a: BladerCardPreferences,
  b: BladerCardPreferences
): boolean {
  return (
    a.format === b.format &&
    a.theme === b.theme &&
    a.accentColor === b.accentColor &&
    a.characterPalette === b.characterPalette &&
    a.showRankingPoints === b.showRankingPoints &&
    a.showWinRate === b.showWinRate &&
    a.showPodiums === b.showPodiums &&
    a.showFinishes === b.showFinishes &&
    a.comboMode === b.comboMode &&
    a.showBio === b.showBio
  );
}

export function BladerSocialCardClient({
  bladerId,
  initialPreferences,
  liveIdentity,
  fallbackSeasonLabel = null,
}: BladerSocialCardClientProps) {
  const toast = useToast();
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const logoRef = React.useRef<HTMLImageElement | null>(null);
  const avatarRef = React.useRef<HTMLImageElement | null>(null);
  const avatarSrcRef = React.useRef<string>("");

  const [periodMode, setPeriodMode] = React.useState<PeriodMode>("active");
  const [prefs, setPrefs] =
    React.useState<BladerCardPreferences>(initialPreferences);
  const [savedPrefs, setSavedPrefs] =
    React.useState<BladerCardPreferences>(initialPreferences);
  const [savingPrefs, setSavingPrefs] = React.useState(false);

  const [statsByPeriod, setStatsByPeriod] = React.useState<
    Partial<Record<PeriodMode, BladerStatsCardPayload>>
  >({});
  const [errorsByPeriod, setErrorsByPeriod] = React.useState<
    Partial<Record<PeriodMode, string>>
  >({});
  const [reloadNonce, setReloadNonce] = React.useState(0);

  const [busyAction, setBusyAction] = React.useState<
    "share" | "download" | "copy-image" | "copy-caption" | null
  >(null);

  const canNativeShare = React.useSyncExternalStore(
    emptySubscribe,
    getCanNativeShare,
    () => false
  );
  const origin = React.useSyncExternalStore(
    emptySubscribe,
    getClientOrigin,
    getServerOrigin
  );

  const currentStatsPayload = statsByPeriod[periodMode] ?? null;
  const currentError = errorsByPeriod[periodMode] ?? null;
  const isLoadingStats = !currentStatsPayload && !currentError;
  const isDirty = !arePrefsEqual(prefs, savedPrefs);

  const currentPreset = SOCIAL_CARD_PRESETS[prefs.format];
  const activeSeasonName =
    statsByPeriod.active?.period.activeSeasonName ??
    fallbackSeasonLabel ??
    "Temporada Atual";
  const effectivePeriodLabel =
    currentStatsPayload?.period.label ??
    (periodMode === "all" ? "Carreira Geral OBA" : activeSeasonName);

  const effectiveIdentity: SocialCardRenderIdentity = React.useMemo(
    () => ({
      id: bladerId,
      nickname: liveIdentity.nickname || currentStatsPayload?.blader.nickname || "Blader",
      name: liveIdentity.name || currentStatsPayload?.blader.name || "",
      city: liveIdentity.city ?? currentStatsPayload?.blader.city ?? null,
      avatarUrl:
        liveIdentity.avatarUrl ?? currentStatsPayload?.blader.avatarUrl ?? null,
      bio: liveIdentity.bio ?? currentStatsPayload?.blader.bio ?? null,
      favoriteAnime:
        liveIdentity.favoriteAnime ??
        currentStatsPayload?.blader.favoriteAnime ??
        null,
      favoriteCombo:
        liveIdentity.favoriteCombo ??
        currentStatsPayload?.blader.favoriteCombo ??
        null,
    }),
    [bladerId, liveIdentity, currentStatsPayload]
  );

  const effectiveStats = currentStatsPayload?.stats ?? EMPTY_STATS;

  // Busca as estatísticas do período apenas quando ainda não estiverem em memória
  React.useEffect(() => {
    if (statsByPeriod[periodMode]) {
      return;
    }

    let cancelled = false;
    const url =
      periodMode === "all"
        ? "/api/meu-painel/stats-card?season=all"
        : "/api/meu-painel/stats-card";

    fetch(url, { credentials: "same-origin" })
      .then(async (res) => {
        const payload = (await res.json().catch(() => null)) as
          | (BladerStatsCardPayload & { error?: string })
          | null;
        if (!res.ok || !payload || !("stats" in payload)) {
          throw new Error(
            payload?.error || "Não foi possível carregar suas estatísticas."
          );
        }
        if (!cancelled) {
          setStatsByPeriod((prev) => ({
            ...prev,
            [periodMode]: payload,
          }));
          setErrorsByPeriod((prev) => {
            if (!prev[periodMode]) return prev;
            const next = { ...prev };
            delete next[periodMode];
            return next;
          });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const message =
            err instanceof Error
              ? err.message
              : "Erro ao carregar estatísticas do Card Social.";
          setErrorsByPeriod((prev) => ({
            ...prev,
            [periodMode]: message,
          }));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [periodMode, statsByPeriod, reloadNonce]);

  // Redesenho instantâneo client-side no HTML5 Canvas 2D (zero requisições ao ajustar opções)
  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    const avatarUrlKey = effectiveIdentity.avatarUrl?.trim() ?? "";

    const draw = (
      logoImg: HTMLImageElement | null,
      avatarImg: HTMLImageElement | null
    ) => {
      if (cancelled || !canvasRef.current) return;
      renderBladerSocialCardToCanvas(canvasRef.current, {
        preferences: prefs,
        periodLabel: effectivePeriodLabel,
        isCareer: periodMode === "all",
        blader: effectiveIdentity,
        stats: effectiveStats,
        logoImage: logoImg,
        avatarImage: avatarImg,
        platformUrl: origin,
      });
    };

    const cachedAvatar =
      avatarSrcRef.current === avatarUrlKey ? avatarRef.current : null;
    draw(logoRef.current, cachedAvatar);

    void Promise.all([
      logoRef.current ? Promise.resolve(logoRef.current) : loadObaLogoImage(),
      avatarUrlKey
        ? cachedAvatar
          ? Promise.resolve(cachedAvatar)
          : loadSocialCardAvatarImage(bladerId, avatarUrlKey)
        : Promise.resolve(null),
      typeof document !== "undefined" && document.fonts?.ready
        ? document.fonts.ready.catch(() => undefined)
        : Promise.resolve(),
    ]).then(([loadedLogo, loadedAvatar]) => {
      if (cancelled) return;
      if (loadedLogo) logoRef.current = loadedLogo;
      avatarSrcRef.current = avatarUrlKey;
      avatarRef.current = loadedAvatar;
      draw(logoRef.current, loadedAvatar);
    });

    return () => {
      cancelled = true;
    };
  }, [
    bladerId,
    prefs,
    effectivePeriodLabel,
    periodMode,
    effectiveIdentity,
    effectiveStats,
    origin,
  ]);

  const handleRetryFetch = () => {
    setErrorsByPeriod((prev) => {
      const next = { ...prev };
      delete next[periodMode];
      return next;
    });
    setReloadNonce((n) => n + 1);
  };

  const handleFormatChange = (format: CardFormat) => {
    setPrefs((prev) => ({ ...prev, format }));
  };

  const handleThemeChange = (theme: CardThemeId) => {
    setPrefs((prev) => ({ ...prev, theme }));
  };

  const handleCharacterPaletteChange = (
    characterPalette: CardCharacterPaletteId
  ) => {
    setPrefs((prev) => ({ ...prev, characterPalette }));
  };

  const handleAccentSwatchChange = (accentColor: CardAccentHex) => {
    // Ao escolher um swatch direto, volta characterPalette para "none" para o destaque refletir imediatamente
    setPrefs((prev) => ({
      ...prev,
      accentColor,
      characterPalette: "none",
    }));
  };

  const handleToggle = (
    key:
      | "showRankingPoints"
      | "showWinRate"
      | "showPodiums"
      | "showFinishes"
      | "showBio"
  ) => {
    setPrefs((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleComboModeChange = (comboMode: CardComboMode) => {
    setPrefs((prev) => ({ ...prev, comboMode }));
  };

  const handleSavePreferences = async () => {
    setSavingPrefs(true);
    const res = await updateCardPreferencesAction(prefs);
    setSavingPrefs(false);

    if (res.error || !res.success) {
      toast.error(res.error ?? "Erro ao salvar preferências.");
      return;
    }

    setSavedPrefs(res.preferences);
    setPrefs(res.preferences);
    toast.success("Preferências do Card Social salvas na sua conta!");
  };

  const shareCaption = React.useMemo(
    () =>
      buildBladerSocialShareCaption({
        nickname: effectiveIdentity.nickname,
        periodLabel: effectivePeriodLabel,
        stats: effectiveStats,
        preferences: prefs,
        favoriteCombo: effectiveIdentity.favoriteCombo,
        originUrl: origin,
      }),
    [effectiveIdentity, effectivePeriodLabel, effectiveStats, prefs, origin]
  );

  const handleDownloadPng = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setBusyAction("download");
    try {
      const blob = await canvasToPngBlob(canvas);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = buildBladerSocialCardFilename(
        effectiveIdentity.nickname,
        effectivePeriodLabel,
        prefs.format
      );
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      toast.success("Card PNG baixado! Pronto para postar.");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Não foi possível gerar o PNG do card."
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleNativeShare = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !canNativeShare) return;
    setBusyAction("share");
    try {
      const blob = await canvasToPngBlob(canvas);
      const file = new File(
        [blob],
        buildBladerSocialCardFilename(
          effectiveIdentity.nickname,
          effectivePeriodLabel,
          prefs.format
        ),
        { type: "image/png" }
      );
      if (!navigator.canShare({ files: [file] })) {
        toast.info(
          "Seu navegador não suporta envio direto de imagem. Baixe o PNG!"
        );
        return;
      }
      await navigator.share({
        title: `Blader Card OBA — ${effectiveIdentity.nickname}`,
        text: shareCaption,
        files: [file],
      });
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      toast.error(
        "Não foi possível abrir o compartilhamento. Use o botão Baixar PNG."
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyImage = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (
      typeof navigator === "undefined" ||
      !navigator.clipboard ||
      typeof window.ClipboardItem === "undefined"
    ) {
      toast.info("Copiar imagem indisponível aqui. Use Baixar PNG.");
      return;
    }

    setBusyAction("copy-image");
    try {
      const blob = await canvasToPngBlob(canvas);
      await navigator.clipboard.write([
        new window.ClipboardItem({ "image/png": blob }),
      ]);
      toast.success("Imagem copiada! Cole no WhatsApp, Discord ou X.");
    } catch {
      toast.error("Não foi possível copiar a imagem. Use Baixar PNG.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyCaption = async () => {
    if (typeof navigator === "undefined" || !navigator.clipboard) {
      toast.error("Área de transferência indisponível neste navegador.");
      return;
    }
    setBusyAction("copy-caption");
    try {
      await navigator.clipboard.writeText(shareCaption);
      toast.success("Legenda copiada para compartilhar!");
    } catch {
      toast.error("Não foi possível copiar a legenda.");
    } finally {
      setBusyAction(null);
    }
  };

  const statToggles: Array<{
    key:
      | "showRankingPoints"
      | "showWinRate"
      | "showPodiums"
      | "showFinishes"
      | "showBio";
    label: string;
  }> = [
    { key: "showRankingPoints", label: "Ranking & Pontos" },
    { key: "showWinRate", label: "Win Rate & Vitórias" },
    { key: "showPodiums", label: "Pódios (🥇🥈🥉)" },
    { key: "showFinishes", label: "Breakdown de Finishes" },
    { key: "showBio", label: "Bio curta" },
  ];

  const activePaletteMeta =
    CARD_CHARACTER_PALETTE_OPTIONS.find(
      (p) => p.id === prefs.characterPalette
    ) ?? CARD_CHARACTER_PALETTE_OPTIONS[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-black text-foreground flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            Gerador de Card Social Exclusivo
          </h2>
          <p className="text-xs text-muted-foreground">
            Personalize seu card para Stories ou Feed e salve suas preferências
            entre celular e PC. A imagem é gerada 100% no seu navegador.
          </p>
        </div>

        <Badge
          variant="outline"
          className={`text-[10px] font-bold self-start sm:self-auto ${
            isDirty
              ? "border-amber-500/50 text-amber-500 bg-amber-500/10"
              : "border-emerald-500/40 text-emerald-500 bg-emerald-500/10"
          }`}
        >
          {isDirty ? "Alterações não salvas" : "Preferências salvas"}
        </Badge>
      </div>

      {currentError && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-destructive">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {currentError}
          </span>
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={handleRetryFetch}
            className="border-destructive/40 text-destructive hover:bg-destructive/10 gap-1 shrink-0"
          >
            <RefreshCw className="h-3 w-3" />
            Tentar novamente
          </Button>
        </div>
      )}

      {/* Layout Mobile-First: Preview ao vivo no topo em mobile, sticky à esquerda no desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-5 items-start">
        {/* PREVIEW & AÇÕES */}
        <div className="order-1 lg:sticky lg:top-20 space-y-3">
          <Card className="border-border/60 bg-card/70 overflow-hidden">
            <CardContent className="p-3.5 sm:p-4 space-y-3">
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span className="font-bold text-foreground flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-fire-yellow" />
                  Preview ao Vivo
                </span>
                <span className="font-mono text-[10px]">
                  {currentPreset.width}×{currentPreset.height} •{" "}
                  {currentPreset.ratioLabel}
                </span>
              </div>

              <div
                className={`relative mx-auto w-full overflow-hidden rounded-2xl border border-border/80 bg-[#07050c] shadow-2xl ${
                  prefs.format === "story"
                    ? "aspect-[9/16] max-w-[290px] sm:max-w-[325px]"
                    : "aspect-[4/5] max-w-[320px] sm:max-w-[355px]"
                }`}
              >
                <canvas
                  ref={canvasRef}
                  className="block h-full w-full object-contain"
                />

                {isLoadingStats && (
                  <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 text-white">
                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                    <span className="text-xs font-bold">
                      Carregando estatísticas...
                    </span>
                  </div>
                )}
              </div>

              {/* Ações principais */}
              <div className="space-y-2 pt-1">
                {canNativeShare ? (
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      disabled={busyAction !== null || isLoadingStats}
                      onClick={() => void handleNativeShare()}
                      className="bg-primary hover:bg-primary/90 text-primary-foreground font-black text-xs gap-1.5 h-10"
                    >
                      {busyAction === "share" ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Share2 className="h-4 w-4" />
                      )}
                      Compartilhar
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      disabled={busyAction !== null || isLoadingStats}
                      onClick={() => void handleDownloadPng()}
                      className="font-bold text-xs gap-1.5 h-10"
                    >
                      {busyAction === "download" ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Download className="h-4 w-4" />
                      )}
                      Baixar PNG
                    </Button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Button
                      type="button"
                      disabled={busyAction !== null || isLoadingStats}
                      onClick={() => void handleDownloadPng()}
                      className="bg-primary hover:bg-primary/90 text-primary-foreground font-black text-xs gap-1.5 h-10"
                    >
                      {busyAction === "download" ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Download className="h-4 w-4" />
                      )}
                      Baixar PNG
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      disabled={busyAction !== null || isLoadingStats}
                      onClick={() => void handleCopyImage()}
                      className="font-bold text-xs gap-1.5 h-10"
                    >
                      {busyAction === "copy-image" ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                      Copiar Imagem
                    </Button>
                  </div>
                )}

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busyAction !== null}
                  onClick={() => void handleCopyCaption()}
                  className="w-full text-xs font-bold gap-1.5 h-9"
                >
                  <MessageSquareText className="h-3.5 w-3.5 text-fire-orange" />
                  Copiar Legenda para Redes
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* CONTROLES DE CUSTOMIZAÇÃO */}
        <div className="order-2 space-y-4">
          {/* 1. Período & Formato */}
          <Card className="border-border/60 bg-card/60">
            <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Trophy className="h-3.5 w-3.5 text-fire-yellow" />
                  Período das Estatísticas
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={periodMode === "active" ? "default" : "outline"}
                    onClick={() => setPeriodMode("active")}
                    className="h-auto py-2 px-2.5 flex flex-col items-start gap-0.5 text-left"
                  >
                    <span className="text-[11px] font-black">Temporada</span>
                    <span className="text-[10px] opacity-80 truncate max-w-full">
                      {activeSeasonName}
                    </span>
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant={periodMode === "all" ? "default" : "outline"}
                    onClick={() => setPeriodMode("all")}
                    className="h-auto py-2 px-2.5 flex flex-col items-start gap-0.5 text-left"
                  >
                    <span className="text-[11px] font-black">Carreira</span>
                    <span className="text-[10px] opacity-80 truncate max-w-full">
                      Geral OBA
                    </span>
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Formato da Imagem
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {SOCIAL_CARD_FORMAT_ORDER.map((formatKey) => {
                    const preset = SOCIAL_CARD_PRESETS[formatKey];
                    const selected = prefs.format === formatKey;
                    return (
                      <Button
                        key={formatKey}
                        type="button"
                        size="sm"
                        variant={selected ? "default" : "outline"}
                        onClick={() => handleFormatChange(formatKey)}
                        className="h-auto py-2 px-2.5 flex flex-col items-start gap-0.5 text-left"
                      >
                        <span className="text-[11px] font-black">
                          {preset.shortLabel}
                        </span>
                        <span className="text-[10px] opacity-80">
                          {formatKey === "story"
                            ? "Stories / Status"
                            : "Instagram / X"}
                        </span>
                      </Button>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 2. Paleta de Personagens (1 paleta por personagem + Padrão OBA) */}
          <Card className="border-border/60 bg-card/60">
            <CardContent className="p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Palette className="h-3.5 w-3.5 text-primary" />
                  Paleta de Personagem
                </div>
                <Badge variant="outline" className="text-[10px] font-bold">
                  Ativa: {activePaletteMeta.label}
                </Badge>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {CARD_CHARACTER_PALETTE_OPTIONS.map((paletteOpt) => {
                  const selected = prefs.characterPalette === paletteOpt.id;
                  return (
                    <button
                      key={paletteOpt.id}
                      type="button"
                      onClick={() =>
                        handleCharacterPaletteChange(paletteOpt.id)
                      }
                      className={`group rounded-xl border p-2.5 text-left transition-all cursor-pointer flex flex-col gap-1.5 ${
                        selected
                          ? "border-primary bg-primary/15 ring-2 ring-primary/35 shadow-sm"
                          : "border-border/60 bg-background/40 hover:border-primary/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1">
                          {paletteOpt.swatches.map((hex, i) => (
                            <span
                              key={`${paletteOpt.id}-${hex}-${i}`}
                              className="h-4 w-4 rounded-full border border-white/25 shadow-sm shrink-0"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                        {selected && (
                          <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="text-xs font-black text-foreground truncate">
                          {paletteOpt.label}
                        </div>
                        <div className="text-[10px] text-muted-foreground leading-tight line-clamp-1">
                          {paletteOpt.shortDesc}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* 3. Tema / Acabamento Visual & Cor de Destaque */}
          <Card className="border-border/60 bg-card/60">
            <CardContent className="p-4 space-y-4">
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Tema / Acabamento Visual
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {CARD_THEME_OPTIONS.map((themeOpt) => {
                    const selected = prefs.theme === themeOpt.id;
                    return (
                      <button
                        key={themeOpt.id}
                        type="button"
                        onClick={() => handleThemeChange(themeOpt.id)}
                        className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                          selected
                            ? "border-primary bg-primary/15 ring-2 ring-primary/30"
                            : "border-border/60 bg-background/40 hover:border-primary/45"
                        }`}
                      >
                        <span
                          className="h-8 w-8 rounded-lg shrink-0 relative border"
                          style={{
                            background: themeOpt.previewBg,
                            borderColor: themeOpt.previewBorder,
                          }}
                        >
                          <span
                            className="absolute bottom-1 right-1 h-2 w-2 rounded-full"
                            style={{ backgroundColor: themeOpt.previewDot }}
                          />
                        </span>
                        <div className="min-w-0">
                          <div className="text-[11px] font-black text-foreground truncate">
                            {themeOpt.label}
                          </div>
                          <div className="text-[10px] text-muted-foreground truncate">
                            {themeOpt.shortDesc}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-border/50">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Cor de Destaque (Padrão OBA)
                  </span>
                  {prefs.characterPalette !== "none" && (
                    <span className="text-[10px] text-muted-foreground">
                      Clicar numa cor alterna para o modo Padrão OBA
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {CARD_ACCENT_SWATCHES.map((swatch) => {
                    const selected =
                      prefs.characterPalette === "none" &&
                      prefs.accentColor === swatch.hex;
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        title={swatch.label}
                        aria-label={`Cor de destaque ${swatch.label}`}
                        onClick={() => handleAccentSwatchChange(swatch.hex)}
                        className={`h-9 w-9 rounded-full border-2 flex items-center justify-center transition-transform cursor-pointer hover:scale-105 ${
                          selected
                            ? "border-foreground scale-110 ring-2 ring-primary/40"
                            : "border-white/25"
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      >
                        {selected && (
                          <Check
                            className={`h-4 w-4 ${
                              swatch.hex === "#edbd03" ||
                              swatch.hex === "#22d3ee"
                                ? "text-zinc-950"
                                : "text-white"
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 4. Estatísticas & Blocos Configuráveis */}
          <Card className="border-border/60 bg-card/60">
            <CardContent className="p-4 space-y-4">
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Swords className="h-3.5 w-3.5 text-fire-orange" />
                  Blocos Exibidos no Card
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {statToggles.map((item) => {
                    const enabled = prefs[item.key];
                    return (
                      <label
                        key={item.key}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs cursor-pointer transition-colors ${
                          enabled
                            ? "border-primary/50 bg-primary/10 text-foreground"
                            : "border-border/60 bg-background/40 text-muted-foreground"
                        }`}
                      >
                        <span className="font-bold">{item.label}</span>
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={() => handleToggle(item.key)}
                          className="h-4 w-4 accent-primary cursor-pointer"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-border/50">
                <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Combo Exibido
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {CARD_COMBO_MODE_OPTIONS.map((opt) => {
                    const selected = prefs.comboMode === opt.id;
                    return (
                      <Button
                        key={opt.id}
                        type="button"
                        size="sm"
                        variant={selected ? "default" : "outline"}
                        onClick={() => handleComboModeChange(opt.id)}
                        className="text-xs font-bold h-9"
                      >
                        {opt.label}
                      </Button>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 5. Persistência entre dispositivos */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border/60 bg-card/60 p-4">
            <div className="space-y-0.5">
              <div className="text-xs font-black text-foreground">
                Sincronizar Preferências
              </div>
              <p className="text-[11px] text-muted-foreground">
                Salve seu formato, tema, paleta e blocos para manter igual no
                celular e no computador.
              </p>
            </div>

            <Button
              type="button"
              size="sm"
              disabled={savingPrefs || !isDirty}
              onClick={() => void handleSavePreferences()}
              className="bg-primary hover:bg-primary/90 text-primary-foreground font-black text-xs gap-1.5 h-9 shrink-0"
            >
              {savingPrefs ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              {savingPrefs ? "Salvando..." : "Salvar Preferências"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
