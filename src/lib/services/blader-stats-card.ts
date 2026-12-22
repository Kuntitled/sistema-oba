import type { SupabaseClient } from "@supabase/supabase-js";
import { formatComboDisplay, inferComboSystem } from "@/lib/combo-rules";
import { sortSeasonRankingEntries } from "@/lib/engine/tournament-engine";
import {
  isValidUuid,
  SLIM_BLADER_SELECT,
  SLIM_PART_SELECT,
  toSlimBladerRow,
} from "@/lib/services/arena-queries";
import {
  normalizeCardPreferences,
  type BladerCardPreferences,
} from "@/lib/validations/card-preferences";
import type { Database, Json } from "@/types/database";
import type {
  BeySystem,
  BladerRow,
  PartRow,
  RankingEntry,
} from "@/types/domain";

export interface BladerStatsCardCombo {
  system: BeySystem | null;
  summaryText: string;
  roundsUsed?: number;
}

export interface BladerStatsCardSeasonOption {
  id: string;
  name: string;
  year: number;
  isActive: boolean;
}

export interface BladerStatsCardPayload {
  period: {
    selectedSeason: string; // season UUID ou "all"
    activeSeasonId: string | null;
    activeSeasonName: string | null;
    label: string;
    isCareer: boolean;
  };
  seasons: BladerStatsCardSeasonOption[];
  blader: {
    id: string;
    nickname: string;
    name: string;
    city: string | null;
    avatarUrl: string | null;
    bio: string | null;
    favoriteAnime: string | null;
    favoriteCombo: BladerStatsCardCombo | null;
  };
  stats: {
    position: number | null;
    totalRankedInSeason: number | null;
    totalPoints: number;
    tournamentsPlayed: number;
    wins: number;
    losses: number;
    matchesPlayed: number;
    winRate: number;
    podiums: {
      first: number;
      second: number;
      third: number;
      total: number;
    };
    finishes: {
      xtreme: number;
      burst: number;
      over: number;
      spin: number;
      total: number;
    };
    mostUsedCombo: (BladerStatsCardCombo & { roundsUsed: number }) | null;
  };
  preferences: BladerCardPreferences;
}

export type GetBladerStatsCardResult =
  | { kind: "ok"; data: BladerStatsCardPayload }
  | { kind: "not_found" }
  | { kind: "invalid_season" };

const OWN_BLADER_SELECT =
  "id, user_id, nickname, name, city, avatar_url, bio, favorite_anime, favorite_system, favorite_blade_id, favorite_lock_chip_id, favorite_over_blade_id, favorite_assist_blade_id, favorite_ratchet_id, favorite_bit_id, card_preferences, is_active, created_at" as const;

const OWN_BLADER_FALLBACK_SELECT =
  "id, user_id, nickname, name, city, avatar_url, bio, favorite_anime, favorite_system, favorite_blade_id, favorite_lock_chip_id, favorite_over_blade_id, favorite_assist_blade_id, favorite_ratchet_id, favorite_bit_id, is_active, created_at" as const;

const RANKING_SEASON_SELECT =
  "id, season_id, blader_id, total_points, tournaments_played, swiss_wins, podiums_count, first_places, second_places, third_places, best_podium, best_position, created_at, updated_at" as const;

const COMBO_TRACKING_SELECT =
  "id, system, blade_id, lock_chip_id, over_blade_id, assist_blade_id, ratchet_id, bit_id, created_at" as const;

interface OwnBladerProjection {
  id: string;
  user_id: string | null;
  nickname: string;
  name: string;
  city: string | null;
  avatar_url: string | null;
  bio: string | null;
  favorite_anime: string | null;
  favorite_system: BeySystem | null;
  favorite_blade_id: string | null;
  favorite_lock_chip_id: string | null;
  favorite_over_blade_id: string | null;
  favorite_assist_blade_id: string | null;
  favorite_ratchet_id: string | null;
  favorite_bit_id: string | null;
  card_preferences?: Json;
  is_active: boolean;
  created_at: string;
}

interface MatchProjection {
  id: string;
  tournament_id: string;
  player1_id: string | null;
  player2_id: string | null;
  winner_id: string | null;
}

interface MatchGameProjection {
  id: string;
  match_id: string;
  scoring_player_id: string | null;
  finish_type: "spin" | "over" | "burst" | "xtreme" | "warning" | "draw";
  player1_combo_id: string | null;
  player2_combo_id: string | null;
  created_at: string;
}

interface ComboProjection {
  id: string;
  system: BeySystem | null;
  blade_id: string | null;
  lock_chip_id: string | null;
  over_blade_id: string | null;
  assist_blade_id: string | null;
  ratchet_id: string | null;
  bit_id: string | null;
  created_at: string;
}

function isMissingCardPreferencesColumnError(
  error: { code?: string; message?: string } | null | undefined
): boolean {
  if (!error) return false;
  if (error.code === "42703") return true;
  return Boolean(error.message?.includes("card_preferences"));
}

async function fetchOwnBlader(
  supabase: SupabaseClient<Database>,
  userId: string
): Promise<OwnBladerProjection | null> {
  const res = await supabase
    .from("bladers")
    .select(OWN_BLADER_SELECT)
    .eq("user_id", userId)
    .maybeSingle();

  if (!res.error) {
    return (res.data as OwnBladerProjection | null) ?? null;
  }

  if (isMissingCardPreferencesColumnError(res.error)) {
    const fallback = await supabase
      .from("bladers")
      .select(OWN_BLADER_FALLBACK_SELECT)
      .eq("user_id", userId)
      .maybeSingle();
    if (fallback.error || !fallback.data) return null;
    return {
      ...(fallback.data as Omit<OwnBladerProjection, "card_preferences">),
      card_preferences: {},
    };
  }

  return null;
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function collectComboPartIds(
  target: Set<string>,
  combo: {
    blade_id: string | null;
    lock_chip_id: string | null;
    over_blade_id: string | null;
    assist_blade_id: string | null;
    ratchet_id: string | null;
    bit_id: string | null;
  }
) {
  if (combo.blade_id) target.add(combo.blade_id);
  if (combo.lock_chip_id) target.add(combo.lock_chip_id);
  if (combo.over_blade_id) target.add(combo.over_blade_id);
  if (combo.assist_blade_id) target.add(combo.assist_blade_id);
  if (combo.ratchet_id) target.add(combo.ratchet_id);
  if (combo.bit_id) target.add(combo.bit_id);
}

export async function getAuthenticatedBladerStatsCard(
  supabase: SupabaseClient<Database>,
  userId: string,
  rawSeasonParam?: string | null
): Promise<GetBladerStatsCardResult> {
  const ownBlader = await fetchOwnBlader(supabase, userId);
  if (!ownBlader) {
    return { kind: "not_found" };
  }

  const { data: seasonRows } = await supabase
    .from("seasons")
    .select("id, year, name, is_active")
    .order("year", { ascending: false });

  const seasons: BladerStatsCardSeasonOption[] = (seasonRows ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    year: s.year,
    isActive: s.is_active,
  }));
  const activeSeason = seasons.find((s) => s.isActive) ?? seasons[0] ?? null;

  const trimmedSeason = rawSeasonParam?.trim() ?? "";
  let isCareer = false;
  let targetSeason: BladerStatsCardSeasonOption | null = null;

  if (trimmedSeason === "all") {
    isCareer = true;
  } else if (!trimmedSeason) {
    if (activeSeason) {
      targetSeason = activeSeason;
    } else {
      isCareer = true;
    }
  } else {
    if (!isValidUuid(trimmedSeason)) {
      return { kind: "invalid_season" };
    }
    const foundSeason = seasons.find((s) => s.id === trimmedSeason) ?? null;
    if (!foundSeason) {
      return { kind: "invalid_season" };
    }
    targetSeason = foundSeason;
  }

  // 1) Ranking, Pontos, Torneios Disputados e Pódios
  let position: number | null = null;
  let totalRankedInSeason: number | null = null;
  let totalPoints = 0;
  let tournamentsPlayed = 0;
  let firstPlaces = 0;
  let secondPlaces = 0;
  let thirdPlaces = 0;
  let podiumsTotal = 0;

  if (!isCareer && targetSeason) {
    const [{ data: rankingRows }, { data: activeBladers }] = await Promise.all([
      supabase
        .from("ranking")
        .select(RANKING_SEASON_SELECT)
        .eq("season_id", targetSeason.id),
      supabase
        .from("bladers")
        .select(SLIM_BLADER_SELECT)
        .eq("is_active", true),
    ]);

    const activeById = new Map<string, BladerRow>();
    for (const b of activeBladers ?? []) {
      activeById.set(b.id, toSlimBladerRow(b));
    }

    const entries: RankingEntry[] = (rankingRows ?? [])
      .filter((r) => activeById.has(r.blader_id))
      .map((r) => ({
        ...r,
        blader: activeById.get(r.blader_id),
      }));

    const sorted = sortSeasonRankingEntries(entries);
    totalRankedInSeason = sorted.length;

    const found = sorted.find((entry) => entry.blader_id === ownBlader.id);
    if (found) {
      position = found.position ?? null;
      totalPoints = found.total_points;
      tournamentsPlayed = found.tournaments_played;
      firstPlaces = found.first_places;
      secondPlaces = found.second_places;
      thirdPlaces = found.third_places;
      podiumsTotal = found.podiums_count;
    }
  } else {
    const { data: allRankingRows } = await supabase
      .from("ranking")
      .select(
        "total_points, tournaments_played, podiums_count, first_places, second_places, third_places"
      )
      .eq("blader_id", ownBlader.id);

    for (const row of allRankingRows ?? []) {
      totalPoints += row.total_points ?? 0;
      tournamentsPlayed += row.tournaments_played ?? 0;
      firstPlaces += row.first_places ?? 0;
      secondPlaces += row.second_places ?? 0;
      thirdPlaces += row.third_places ?? 0;
      podiumsTotal += row.podiums_count ?? 0;
    }
  }

  // 2) Partidas ranqueadas, Win Rate, Breakdown de Finishes (isolando 'warning') e Combo mais usado via match_games
  let tournamentsQuery = supabase
    .from("tournaments")
    .select("id")
    .in("status", ["ongoing", "finished"])
    .neq("category", "amistoso");

  if (!isCareer && targetSeason) {
    tournamentsQuery = tournamentsQuery.eq("season_id", targetSeason.id);
  }

  const { data: tourRows } = await tournamentsQuery;
  const tournamentIds = (tourRows ?? []).map((t) => t.id);

  let wins = 0;
  let losses = 0;
  let xtreme = 0;
  let burst = 0;
  let over = 0;
  let spin = 0;

  const comboUsageById = new Map<
    string,
    { roundsUsed: number; latestAt: string }
  >();

  if (tournamentIds.length > 0) {
    const matches: MatchProjection[] = [];
    for (const chunk of chunkArray(tournamentIds, 50)) {
      const { data: chunkMatches } = await supabase
        .from("matches")
        .select("id, tournament_id, player1_id, player2_id, winner_id")
        .in("tournament_id", chunk)
        .eq("status", "finished")
        .eq("is_bye", false)
        .or(`player1_id.eq.${ownBlader.id},player2_id.eq.${ownBlader.id}`);

      if (chunkMatches) {
        matches.push(...(chunkMatches as MatchProjection[]));
      }
    }

    const matchById = new Map<string, MatchProjection>();
    for (const m of matches) {
      matchById.set(m.id, m);
      if (m.winner_id === ownBlader.id) {
        wins += 1;
      } else if (m.winner_id !== null) {
        losses += 1;
      }
    }

    const matchIds = matches.map((m) => m.id);
    if (matchIds.length > 0) {
      const games: MatchGameProjection[] = [];
      for (const chunk of chunkArray(matchIds, 80)) {
        const { data: chunkGames } = await supabase
          .from("match_games")
          .select(
            "id, match_id, scoring_player_id, finish_type, player1_combo_id, player2_combo_id, created_at"
          )
          .in("match_id", chunk);

        if (chunkGames) {
          games.push(...(chunkGames as MatchGameProjection[]));
        }
      }

      for (const game of games) {
        // Isolamento rigoroso: warning (penalidade) e draw não entram em finishes nem contagem de rounds de combos
        if (game.finish_type === "warning" || game.finish_type === "draw") {
          continue;
        }

        if (game.scoring_player_id === ownBlader.id) {
          if (game.finish_type === "xtreme") xtreme += 1;
          else if (game.finish_type === "burst") burst += 1;
          else if (game.finish_type === "over") over += 1;
          else if (game.finish_type === "spin") spin += 1;
        }

        const match = matchById.get(game.match_id);
        if (!match) continue;

        const usedComboId =
          match.player1_id === ownBlader.id
            ? game.player1_combo_id
            : match.player2_id === ownBlader.id
              ? game.player2_combo_id
              : null;

        if (usedComboId) {
          const prev = comboUsageById.get(usedComboId);
          if (!prev) {
            comboUsageById.set(usedComboId, {
              roundsUsed: 1,
              latestAt: game.created_at,
            });
          } else {
            prev.roundsUsed += 1;
            if (game.created_at > prev.latestAt) {
              prev.latestAt = game.created_at;
            }
          }
        }
      }
    }
  }

  // 3) Hidratação de combos (Favorito e Mais Usado via match_games) com projeção explícita
  const usedComboIds = Array.from(comboUsageById.keys());
  const usedComboRows: ComboProjection[] = [];

  if (usedComboIds.length > 0) {
    for (const chunk of chunkArray(usedComboIds, 80)) {
      const { data: chunkCombos } = await supabase
        .from("registration_combos")
        .select(COMBO_TRACKING_SELECT)
        .in("id", chunk);

      if (chunkCombos) {
        usedComboRows.push(...(chunkCombos as ComboProjection[]));
      }
    }
  }

  const allPartIds = new Set<string>();
  collectComboPartIds(allPartIds, {
    blade_id: ownBlader.favorite_blade_id,
    lock_chip_id: ownBlader.favorite_lock_chip_id,
    over_blade_id: ownBlader.favorite_over_blade_id,
    assist_blade_id: ownBlader.favorite_assist_blade_id,
    ratchet_id: ownBlader.favorite_ratchet_id,
    bit_id: ownBlader.favorite_bit_id,
  });
  for (const combo of usedComboRows) {
    collectComboPartIds(allPartIds, combo);
  }

  const partsById = new Map<string, PartRow>();
  if (allPartIds.size > 0) {
    for (const chunk of chunkArray(Array.from(allPartIds), 120)) {
      const { data: partRows } = await supabase
        .from("parts_catalog")
        .select(SLIM_PART_SELECT)
        .in("id", chunk);

      for (const p of partRows ?? []) {
        partsById.set(p.id, p as PartRow);
      }
    }
  }

  const resolveDisplay = (combo: {
    system: BeySystem | null;
    blade_id: string | null;
    lock_chip_id: string | null;
    over_blade_id: string | null;
    assist_blade_id: string | null;
    ratchet_id: string | null;
    bit_id: string | null;
  }) =>
    formatComboDisplay({
      system: combo.system,
      blade: combo.blade_id ? (partsById.get(combo.blade_id) ?? null) : null,
      lockChip: combo.lock_chip_id
        ? (partsById.get(combo.lock_chip_id) ?? null)
        : null,
      overBlade: combo.over_blade_id
        ? (partsById.get(combo.over_blade_id) ?? null)
        : null,
      assistBlade: combo.assist_blade_id
        ? (partsById.get(combo.assist_blade_id) ?? null)
        : null,
      ratchet: combo.ratchet_id
        ? (partsById.get(combo.ratchet_id) ?? null)
        : null,
      bit: combo.bit_id ? (partsById.get(combo.bit_id) ?? null) : null,
    });

  const favoriteDisplay = resolveDisplay({
    system: ownBlader.favorite_system,
    blade_id: ownBlader.favorite_blade_id,
    lock_chip_id: ownBlader.favorite_lock_chip_id,
    over_blade_id: ownBlader.favorite_over_blade_id,
    assist_blade_id: ownBlader.favorite_assist_blade_id,
    ratchet_id: ownBlader.favorite_ratchet_id,
    bit_id: ownBlader.favorite_bit_id,
  });

  const favoriteCombo: BladerStatsCardCombo | null = favoriteDisplay.summaryText
    ? {
        system: favoriteDisplay.system,
        summaryText: favoriteDisplay.summaryText,
      }
    : null;

  // Agrupa combos usados por assinatura normalizada das peças (combina versões idênticas)
  const aggregatedCombos = new Map<
    string,
    { row: ComboProjection; roundsUsed: number; latestAt: string }
  >();

  for (const row of usedComboRows) {
    const usage = comboUsageById.get(row.id);
    if (!usage || usage.roundsUsed <= 0) continue;

    const blade = row.blade_id ? (partsById.get(row.blade_id) ?? null) : null;
    const lockChip = row.lock_chip_id
      ? (partsById.get(row.lock_chip_id) ?? null)
      : null;
    const overBlade = row.over_blade_id
      ? (partsById.get(row.over_blade_id) ?? null)
      : null;
    const assistBlade = row.assist_blade_id
      ? (partsById.get(row.assist_blade_id) ?? null)
      : null;

    const inferredSystem = inferComboSystem({
      system: row.system,
      blade,
      lockChip,
      overBlade,
      assistBlade,
    });

    const signature = [
      inferredSystem ?? "",
      row.lock_chip_id ?? "",
      row.over_blade_id ?? "",
      row.blade_id ?? "",
      row.assist_blade_id ?? "",
      row.ratchet_id ?? "",
      row.bit_id ?? "",
    ].join("|");

    if (signature === "||||||") continue;

    const existing = aggregatedCombos.get(signature);
    if (!existing) {
      aggregatedCombos.set(signature, {
        row,
        roundsUsed: usage.roundsUsed,
        latestAt: usage.latestAt,
      });
    } else {
      existing.roundsUsed += usage.roundsUsed;
      if (usage.latestAt > existing.latestAt) {
        existing.latestAt = usage.latestAt;
      }
    }
  }

  let bestComboEntry: {
    row: ComboProjection;
    roundsUsed: number;
    latestAt: string;
  } | null = null;

  for (const candidate of aggregatedCombos.values()) {
    if (
      !bestComboEntry ||
      candidate.roundsUsed > bestComboEntry.roundsUsed ||
      (candidate.roundsUsed === bestComboEntry.roundsUsed &&
        candidate.latestAt > bestComboEntry.latestAt)
    ) {
      bestComboEntry = candidate;
    }
  }

  let mostUsedCombo: (BladerStatsCardCombo & { roundsUsed: number }) | null =
    null;
  if (bestComboEntry) {
    const display = resolveDisplay(bestComboEntry.row);
    if (display.summaryText) {
      mostUsedCombo = {
        system: display.system,
        summaryText: display.summaryText,
        roundsUsed: bestComboEntry.roundsUsed,
      };
    }
  }

  const matchesPlayed = wins + losses;
  const winRate =
    matchesPlayed > 0 ? Math.round((wins / matchesPlayed) * 1000) / 10 : 0;
  const finishesTotal = xtreme + burst + over + spin;

  return {
    kind: "ok",
    data: {
      period: {
        selectedSeason: isCareer ? "all" : (targetSeason?.id ?? "all"),
        activeSeasonId: activeSeason?.id ?? null,
        activeSeasonName: activeSeason?.name ?? null,
        label: isCareer
          ? "Carreira Geral OBA"
          : (targetSeason?.name ?? "Temporada Atual"),
        isCareer,
      },
      seasons,
      blader: {
        id: ownBlader.id,
        nickname: ownBlader.nickname,
        name: ownBlader.name,
        city: ownBlader.city,
        avatarUrl: ownBlader.avatar_url,
        bio: ownBlader.bio,
        favoriteAnime: ownBlader.favorite_anime,
        favoriteCombo,
      },
      stats: {
        position,
        totalRankedInSeason,
        totalPoints,
        tournamentsPlayed,
        wins,
        losses,
        matchesPlayed,
        winRate,
        podiums: {
          first: firstPlaces,
          second: secondPlaces,
          third: thirdPlaces,
          total: podiumsTotal,
        },
        finishes: {
          xtreme,
          burst,
          over,
          spin,
          total: finishesTotal,
        },
        mostUsedCombo,
      },
      preferences: normalizeCardPreferences(ownBlader.card_preferences),
    },
  };
}
