import { createPublicClient } from "@/lib/supabase/public";
import { getTournamentLiveComboLabels } from "@/lib/services/tournament-live";
import type {
  Arena,
  BladerRow,
  Match,
  MatchGame,
  SeasonRow,
  Tournament,
  TournamentParticipant,
  TournamentResult,
} from "@/types/domain";

const PUBLIC_TOURNAMENT_COLUMNS =
  "id, season_id, ruleset_id, name, slug, location, event_date, event_time, category, format, swiss_rounds, top_cut_size, status, registration_status, max_players, created_at, updated_at" as const;

const PUBLIC_BLADER_COLUMNS =
  "id, name, nickname, avatar_url, is_active, created_at, updated_at" as const;

const PUBLIC_ARENA_COLUMNS =
  "id, tournament_id, name, display_order, status, current_match_id, created_at, updated_at" as const;

const PUBLIC_PARTICIPANT_COLUMNS =
  "id, tournament_id, blader_id, seed, is_dropped, created_at" as const;

const PUBLIC_MATCH_COLUMNS =
  "id, tournament_id, arena_id, round, match_number, stage, bracket_label, player1_id, player2_id, player1_score, player2_score, target_score, winner_id, status, is_bye, is_wo, is_tiebreaker, next_match_id, next_match_slot, loser_next_match_id, loser_next_match_slot, started_at, finished_at, created_at, updated_at" as const;

const PUBLIC_GAME_COLUMNS =
  "id, match_id, round_number, scoring_player_id, finish_type, points_awarded, player1_combo_id, player2_combo_id, created_at" as const;

const PUBLIC_RESULT_COLUMNS =
  "id, tournament_id, blader_id, final_position, swiss_wins, swiss_points, is_swiss_leader, swiss_leader_bonus, podium_points, points_earned" as const;

type SlimBladerRow = Pick<
  BladerRow,
  "id" | "name" | "nickname" | "avatar_url" | "is_active" | "created_at" | "updated_at"
>;

type SlimTournamentRow = Pick<
  Tournament,
  | "id"
  | "season_id"
  | "ruleset_id"
  | "name"
  | "slug"
  | "location"
  | "event_date"
  | "event_time"
  | "category"
  | "format"
  | "swiss_rounds"
  | "top_cut_size"
  | "status"
  | "registration_status"
  | "max_players"
  | "created_at"
  | "updated_at"
>;

function toPublicBladerRow(row: SlimBladerRow): BladerRow {
  return {
    id: row.id,
    user_id: null,
    name: row.name,
    nickname: row.nickname,
    city: null,
    avatar_url: row.avatar_url,
    bio: null,
    favorite_anime: null,
    favorite_system: null,
    favorite_blade_id: null,
    favorite_lock_chip_id: null,
    favorite_over_blade_id: null,
    favorite_assist_blade_id: null,
    favorite_ratchet_id: null,
    favorite_bit_id: null,
    card_preferences: {},
    is_active: row.is_active,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function toPublicTournament(
  row: SlimTournamentRow,
  season: SeasonRow | null
): Tournament {
  return {
    id: row.id,
    season_id: row.season_id,
    ruleset_id: row.ruleset_id,
    name: row.name,
    slug: row.slug,
    description: null,
    location: row.location,
    location_url: null,
    event_date: row.event_date,
    event_time: row.event_time,
    prize_info: null,
    category: row.category ?? "semanal",
    format: row.format,
    swiss_rounds: row.swiss_rounds ?? 4,
    top_cut_size: row.top_cut_size,
    status: row.status,
    registration_status: row.registration_status,
    entry_fee: null,
    max_players: row.max_players,
    created_by: null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    season,
  };
}

export interface PublicTournamentLivePayload {
  tournament: Tournament;
  participants: TournamentParticipant[];
  matches: Match[];
  games: MatchGame[];
  arenas: Arena[];
  comboLabels: Record<string, string>;
  results: TournamentResult[];
  fetchedAt: string;
}

export interface PublicHomeLivePayload {
  tournament: Tournament | null;
  arenas: Arena[];
  fetchedAt: string;
}

/**
 * Monta payload enxuto e público para o endpoint cacheado na borda (`/api/public/tournaments/[slug]/live`).
 * Respeita integralmente o sigilo de decklists (somente `comboLabels` já usados em `ongoing`/`finished`).
 */
export async function getPublicTournamentLivePayloadBySlug(
  slug: string
): Promise<PublicTournamentLivePayload | null> {
  const cleanSlug = slug.trim();
  if (!cleanSlug) return null;

  const supabase = createPublicClient();

  const { data: tournamentRow, error: tourError } = await supabase
    .from("tournaments")
    .select(PUBLIC_TOURNAMENT_COLUMNS)
    .eq("slug", cleanSlug)
    .maybeSingle();

  if (tourError || !tournamentRow) {
    return null;
  }

  const tournamentId = tournamentRow.id;
  const shouldFetchResults = tournamentRow.status === "finished";

  const [seasonRes, participantsRes, matchesRes, arenasRes, resultsRes] =
    await Promise.all([
      tournamentRow.season_id
        ? supabase
            .from("seasons")
            .select(
              "id, year, name, starts_at, ends_at, is_active, created_at, updated_at"
            )
            .eq("id", tournamentRow.season_id)
            .maybeSingle()
        : Promise.resolve({ data: null as SeasonRow | null }),
      supabase
        .from("tournament_participants")
        .select(PUBLIC_PARTICIPANT_COLUMNS)
        .eq("tournament_id", tournamentId)
        .order("seed", { ascending: true, nullsFirst: false })
        .order("created_at", { ascending: true }),
      supabase
        .from("matches")
        .select(PUBLIC_MATCH_COLUMNS)
        .eq("tournament_id", tournamentId)
        .order("stage", { ascending: true })
        .order("round", { ascending: true })
        .order("match_number", { ascending: true }),
      supabase
        .from("arenas")
        .select(PUBLIC_ARENA_COLUMNS)
        .eq("tournament_id", tournamentId)
        .order("display_order", { ascending: true })
        .order("created_at", { ascending: true }),
      shouldFetchResults
        ? supabase
            .from("tournament_results")
            .select(PUBLIC_RESULT_COLUMNS)
            .eq("tournament_id", tournamentId)
            .order("final_position", { ascending: true })
        : Promise.resolve({ data: [] }),
    ]);

  const participantRows = participantsRes.data ?? [];
  const matchRows = matchesRes.data ?? [];
  const arenaRows = arenasRes.data ?? [];
  const resultRows = resultsRes.data ?? [];

  const matchIds = matchRows.map((m) => m.id);
  const bladerIds = new Set<string>();
  for (const p of participantRows) bladerIds.add(p.blader_id);
  for (const m of matchRows) {
    if (m.player1_id) bladerIds.add(m.player1_id);
    if (m.player2_id) bladerIds.add(m.player2_id);
    if (m.winner_id) bladerIds.add(m.winner_id);
  }
  for (const r of resultRows) bladerIds.add(r.blader_id);

  const [gameRowsRes, bladersRes] = await Promise.all([
    matchIds.length > 0
      ? supabase
          .from("match_games")
          .select(PUBLIC_GAME_COLUMNS)
          .in("match_id", matchIds)
          .order("round_number", { ascending: true })
      : Promise.resolve({ data: [] }),
    bladerIds.size > 0
      ? supabase
          .from("bladers")
          .select(PUBLIC_BLADER_COLUMNS)
          .in("id", Array.from(bladerIds))
      : Promise.resolve({ data: [] }),
  ]);

  const gameRows = gameRowsRes.data ?? [];
  const bladersById = new Map<string, BladerRow>();
  for (const b of bladersRes.data ?? []) {
    bladersById.set(b.id, toPublicBladerRow(b));
  }

  const arenaById = new Map(arenaRows.map((a) => [a.id, a]));

  const games: MatchGame[] = gameRows.map((g) => ({
    ...g,
    scoring_player: g.scoring_player_id
      ? (bladersById.get(g.scoring_player_id) ?? null)
      : null,
  }));

  const gamesByMatch = new Map<string, MatchGame[]>();
  for (const g of games) {
    const arr = gamesByMatch.get(g.match_id) ?? [];
    arr.push(g);
    gamesByMatch.set(g.match_id, arr);
  }

  const matches: Match[] = matchRows.map((m) => ({
    ...m,
    player1: m.player1_id ? (bladersById.get(m.player1_id) ?? null) : null,
    player2: m.player2_id ? (bladersById.get(m.player2_id) ?? null) : null,
    winner: m.winner_id ? (bladersById.get(m.winner_id) ?? null) : null,
    arena: m.arena_id ? (arenaById.get(m.arena_id) ?? null) : null,
    games: gamesByMatch.get(m.id) ?? [],
  }));

  const matchById = new Map(matches.map((m) => [m.id, m]));

  const arenas: Arena[] = arenaRows.map((a) => ({
    ...a,
    current_match: a.current_match_id
      ? (matchById.get(a.current_match_id) ?? null)
      : null,
  }));

  const participants: TournamentParticipant[] = participantRows.map((p) => ({
    ...p,
    blader: bladersById.get(p.blader_id) ?? null,
  }));

  const results: TournamentResult[] = resultRows.map((r) => ({
    ...r,
    swiss_wins: r.swiss_wins ?? 0,
    swiss_points: r.swiss_points ?? 0,
    is_swiss_leader: r.is_swiss_leader ?? false,
    swiss_leader_bonus: r.swiss_leader_bonus ?? 0,
    podium_points: r.podium_points ?? 0,
    blader: bladersById.get(r.blader_id),
  }));

  const comboLabels =
    tournamentRow.status === "ongoing" || tournamentRow.status === "finished"
      ? await getTournamentLiveComboLabels(tournamentId, {
          tournamentStatus: tournamentRow.status,
          games: gameRows,
        })
      : {};

  return {
    tournament: toPublicTournament(tournamentRow, seasonRes.data ?? null),
    participants,
    matches,
    games,
    arenas,
    comboLabels,
    results,
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Monta payload enxuto e público para o banner ao vivo da Home (`/api/public/home-live`).
 */
export async function getPublicHomeLivePayload(): Promise<PublicHomeLivePayload> {
  const supabase = createPublicClient();
  const { data: candidates } = await supabase
    .from("tournaments")
    .select(PUBLIC_TOURNAMENT_COLUMNS)
    .in("status", ["ongoing", "open"])
    .order("event_date", { ascending: false })
    .limit(5);

  const selectedRow =
    (candidates ?? []).find((t) => t.status === "ongoing") ??
    (candidates ?? []).find((t) => t.status === "open") ??
    null;

  if (!selectedRow) {
    return {
      tournament: null,
      arenas: [],
      fetchedAt: new Date().toISOString(),
    };
  }

  const tournament = toPublicTournament(selectedRow, null);

  if (selectedRow.status !== "ongoing") {
    return {
      tournament,
      arenas: [],
      fetchedAt: new Date().toISOString(),
    };
  }

  const { data: arenaRows } = await supabase
    .from("arenas")
    .select(PUBLIC_ARENA_COLUMNS)
    .eq("tournament_id", selectedRow.id)
    .order("display_order", { ascending: true })
    .order("created_at", { ascending: true });

  const safeArenaRows = arenaRows ?? [];
  const currentMatchIds = Array.from(
    new Set(
      safeArenaRows
        .map((a) => a.current_match_id)
        .filter((id): id is string => Boolean(id))
    )
  );

  const { data: matchRows } =
    currentMatchIds.length > 0
      ? await supabase
          .from("matches")
          .select(PUBLIC_MATCH_COLUMNS)
          .in("id", currentMatchIds)
      : { data: [] };

  const safeMatches = matchRows ?? [];
  const bladerIds = new Set<string>();
  for (const m of safeMatches) {
    if (m.player1_id) bladerIds.add(m.player1_id);
    if (m.player2_id) bladerIds.add(m.player2_id);
    if (m.winner_id) bladerIds.add(m.winner_id);
  }

  const { data: bladerRows } =
    bladerIds.size > 0
      ? await supabase
          .from("bladers")
          .select(PUBLIC_BLADER_COLUMNS)
          .in("id", Array.from(bladerIds))
      : { data: [] };

  const bladersById = new Map<string, BladerRow>();
  for (const b of bladerRows ?? []) {
    bladersById.set(b.id, toPublicBladerRow(b));
  }

  const matchById = new Map<string, Match>();
  for (const m of safeMatches) {
    matchById.set(m.id, {
      ...m,
      player1: m.player1_id ? (bladersById.get(m.player1_id) ?? null) : null,
      player2: m.player2_id ? (bladersById.get(m.player2_id) ?? null) : null,
      winner: m.winner_id ? (bladersById.get(m.winner_id) ?? null) : null,
    });
  }

  const arenas: Arena[] = safeArenaRows.map((a) => ({
    ...a,
    tournament: selectedRow as unknown as Tournament,
    current_match: a.current_match_id
      ? (matchById.get(a.current_match_id) ?? null)
      : null,
  }));

  return {
    tournament,
    arenas,
    fetchedAt: new Date().toISOString(),
  };
}
