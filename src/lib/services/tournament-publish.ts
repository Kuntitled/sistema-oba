import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_SWISS_ROUNDS } from "@/lib/constants";
import {
  computeFinalTournamentResults,
  computeSwissStandings,
} from "@/lib/engine/tournament-engine";
import {
  ensureSeasonForDate,
  recalculateSeasonRanking,
} from "@/lib/services/ranking-recalc";
import { fetchTournamentEngineSnapshot } from "@/lib/services/tournament-queries";
import type { Database } from "@/types/database";

export interface PublishTournamentOptions {
  allowUnresolvedTie?: boolean;
  releaseInMatchArenas?: boolean;
  requireCompleteMatches?: boolean;
  preserveManualResultsIfNoMatches?: boolean;
}

export interface PublishTournamentResult {
  success?: boolean;
  published?: boolean;
  slug?: string | null;
  error?: string;
}

export async function publishTournamentResultsAndRanking(
  supabase: SupabaseClient<Database>,
  tournamentId: string,
  options?: PublishTournamentOptions
): Promise<PublishTournamentResult> {
  const snapshot = await fetchTournamentEngineSnapshot(supabase, tournamentId);

  if (snapshot.schemaMissing || !snapshot.tournament) {
    return { error: "Torneio não encontrado." };
  }

  const tournament = snapshot.tournament;

  if (
    snapshot.matches.length === 0 &&
    options?.preserveManualResultsIfNoMatches
  ) {
    let seasonId = tournament.season_id;
    if (!seasonId) {
      seasonId = await ensureSeasonForDate(supabase, tournament.event_date);
    }

    const { error: tourUpdateError } = await supabase
      .from("tournaments")
      .update({
        status: "finished",
        registration_status: "finished",
        season_id: seasonId,
      })
      .eq("id", tournamentId);

    if (tourUpdateError) {
      return {
        error: `Erro ao encerrar torneio: ${tourUpdateError.message}`,
      };
    }

    const { count: existingResultsCount } = await supabase
      .from("tournament_results")
      .select("id", { count: "exact", head: true })
      .eq("tournament_id", tournamentId);

    const hasResults = (existingResultsCount ?? 0) > 0;
    if (hasResults && seasonId) {
      await recalculateSeasonRanking(supabase, seasonId);
    }

    return {
      success: true,
      published: hasResults,
      slug: tournament.slug,
    };
  }

  if (options?.requireCompleteMatches !== false) {
    const openMatches = snapshot.matches.filter(
      (m) => m.status === "pending" || m.status === "in_progress"
    );
    if (openMatches.length > 0) {
      return {
        error: `Ainda existem ${openMatches.length} partida(s) em aberto ou ao vivo neste torneio.`,
      };
    }
  }

  const summary = computeSwissStandings(
    snapshot.participants,
    snapshot.matches,
    snapshot.games,
    {
      format: tournament.format,
      topCutSize: tournament.top_cut_size,
    }
  );

  const hasTopCut = snapshot.matches.some(
    (m) => m.stage === "top_cut" && m.status !== "cancelled"
  );

  if (summary.currentSwissRound === 0 && !hasTopCut) {
    return {
      error:
        "Execute pelo menos 1 rodada antes de encerrar e publicar o torneio.",
    };
  }

  if (
    (summary.hasAbsoluteLeaderTie || summary.hasUnresolvedDecisiveTie) &&
    !options?.allowUnresolvedTie
  ) {
    return {
      error:
        "Há empate em Vitórias/Derrotas e Saldo de Pontos em posição decisiva. Resolva com partida extra de desempate ou confirme prosseguir mesmo assim.",
    };
  }

  if (tournament.format === "swiss_top_cut" && !hasTopCut) {
    return {
      error:
        "Este torneio é Suíço + Top Cut. Gere e finalize a chave Top Cut antes de encerrar.",
    };
  }

  const previewResults = computeFinalTournamentResults(
    tournament,
    snapshot.participants,
    snapshot.matches,
    snapshot.games
  );

  if (previewResults.length === 0) {
    return { error: "Nenhum resultado disponível para publicar." };
  }

  await supabase
    .from("tournament_results")
    .delete()
    .eq("tournament_id", tournamentId);

  const { error: insertError } = await supabase
    .from("tournament_results")
    .insert(
      previewResults.map((r) => ({
        tournament_id: tournamentId,
        blader_id: r.bladerId,
        final_position: r.finalPosition,
        swiss_wins: r.swissWins,
        swiss_points: r.swissPoints,
        is_swiss_leader: r.isSwissLeader,
        swiss_leader_bonus: r.swissLeaderBonus,
        podium_points: r.podiumPoints,
        points_earned: r.pointsEarned,
      }))
    );

  if (insertError) {
    return {
      error: `Erro ao gravar resultados oficiais: ${insertError.message}`,
    };
  }

  let seasonId = tournament.season_id;
  if (!seasonId) {
    seasonId = await ensureSeasonForDate(supabase, tournament.event_date);
  }

  const { error: updateTournamentError } = await supabase
    .from("tournaments")
    .update({
      status: "finished",
      registration_status: "finished",
      season_id: seasonId,
    })
    .eq("id", tournamentId);

  if (updateTournamentError) {
    return {
      error: `Resultados salvos, mas houve erro ao atualizar o torneio: ${updateTournamentError.message}`,
    };
  }

  if (options?.releaseInMatchArenas !== false) {
    await supabase
      .from("arenas")
      .update({
        status: "available",
        current_match_id: null,
      })
      .eq("tournament_id", tournamentId)
      .eq("status", "in_match");
  }

  if (seasonId) {
    await recalculateSeasonRanking(supabase, seasonId);
  }

  return {
    success: true,
    published: true,
    slug: tournament.slug,
  };
}

/**
 * Avalia se todas as rodadas/fases previstas de um torneio foram finalizadas e,
 * em caso afirmativo, publica automaticamente pódio e ranking usando o Admin Client.
 */
export async function tryAutoPublishCompletedTournament(
  tournamentId: string,
  options?: { releaseInMatchArenas?: boolean }
): Promise<{ autoPublished: boolean; slug: string | null }> {
  const admin = createAdminClient();
  if (!admin) {
    return { autoPublished: false, slug: null };
  }

  const snapshot = await fetchTournamentEngineSnapshot(admin, tournamentId);
  if (snapshot.schemaMissing || !snapshot.tournament) {
    return { autoPublished: false, slug: null };
  }

  const tournament = snapshot.tournament;
  if (tournament.status === "finished") {
    return { autoPublished: false, slug: tournament.slug };
  }

  const validMatches = snapshot.matches.filter((m) => m.status !== "cancelled");
  if (validMatches.length === 0) {
    return { autoPublished: false, slug: tournament.slug };
  }

  const hasOpenMatches = validMatches.some(
    (m) => m.status === "pending" || m.status === "in_progress"
  );
  if (hasOpenMatches) {
    return { autoPublished: false, slug: tournament.slug };
  }

  const topCutMatches = validMatches.filter((m) => m.stage === "top_cut");
  const usesTopCut =
    tournament.format === "swiss_top_cut" ||
    tournament.format === "single_elim" ||
    tournament.format === "double_elim" ||
    topCutMatches.length > 0;

  if (usesTopCut) {
    if (
      topCutMatches.length === 0 ||
      topCutMatches.some((m) => m.status !== "finished")
    ) {
      return { autoPublished: false, slug: tournament.slug };
    }

    const finalMatch =
      topCutMatches.find((m) => m.bracket_label === "Grande Final") ??
      topCutMatches
        .filter((m) => m.bracket_label !== "Disputa de 3º Lugar")
        .sort((a, b) => b.round - a.round || a.match_number - b.match_number)[0];

    if (!finalMatch || finalMatch.status !== "finished" || !finalMatch.winner_id) {
      return { autoPublished: false, slug: tournament.slug };
    }
  } else {
    const summary = computeSwissStandings(
      snapshot.participants,
      snapshot.matches,
      snapshot.games,
      {
        format: tournament.format,
        topCutSize: tournament.top_cut_size,
      }
    );

    const requiredRounds = tournament.swiss_rounds ?? DEFAULT_SWISS_ROUNDS;
    if (
      summary.currentSwissRound < requiredRounds ||
      summary.hasAbsoluteLeaderTie ||
      summary.hasUnresolvedDecisiveTie
    ) {
      return { autoPublished: false, slug: tournament.slug };
    }
  }

  const publishRes = await publishTournamentResultsAndRanking(
    admin,
    tournamentId,
    {
      allowUnresolvedTie: false,
      releaseInMatchArenas: options?.releaseInMatchArenas ?? false,
      requireCompleteMatches: true,
    }
  );

  return {
    autoPublished: Boolean(publishRes.success && publishRes.published),
    slug: tournament.slug,
  };
}

/**
 * Reverte publicação automática caso o último lance de um torneio recém-encerrado
 * seja desfeito ou reiniciado na arena.
 */
export async function revertAutoPublishedTournamentIfReopened(
  tournamentId: string
): Promise<{ reverted: boolean; slug: string | null }> {
  const admin = createAdminClient();
  if (!admin) {
    return { reverted: false, slug: null };
  }

  const { data: tournament } = await admin
    .from("tournaments")
    .select("id, slug, status, season_id")
    .eq("id", tournamentId)
    .maybeSingle();

  if (!tournament || tournament.status !== "finished") {
    return { reverted: false, slug: tournament?.slug ?? null };
  }

  const { error: revertError } = await admin
    .from("tournaments")
    .update({ status: "ongoing" })
    .eq("id", tournamentId);

  if (revertError) {
    return { reverted: false, slug: tournament.slug };
  }

  await admin
    .from("tournament_results")
    .delete()
    .eq("tournament_id", tournamentId);

  if (tournament.season_id) {
    await recalculateSeasonRanking(admin, tournament.season_id);
  }

  return { reverted: true, slug: tournament.slug };
}
