import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedBladerStatsCard } from "@/lib/services/blader-stats-card";

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "Não autenticado." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Nunca aceita blader_id externo — busca exclusivamente o Blader vinculado ao user.id autenticado
  const season = request.nextUrl.searchParams.get("season");
  const result = await getAuthenticatedBladerStatsCard(
    supabase,
    user.id,
    season
  );

  if (result.kind === "invalid_season") {
    return NextResponse.json(
      { error: "Temporada informada é inválida." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (result.kind === "not_found") {
    return NextResponse.json(
      { error: "Perfil de Blader não encontrado para esta conta." },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(result.data, {
    status: 200,
    headers: {
      "Cache-Control": "private, max-age=60",
      Vary: "Cookie",
    },
  });
}
