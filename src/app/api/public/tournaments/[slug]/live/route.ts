import { NextResponse } from "next/server";
import { getPublicTournamentLivePayloadBySlug } from "@/lib/services/public-live";

const EDGE_CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=5, stale-while-revalidate=10",
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const payload = await getPublicTournamentLivePayloadBySlug(slug);

  if (!payload) {
    return NextResponse.json(
      { error: "Torneio não encontrado." },
      { status: 404, headers: EDGE_CACHE_HEADERS }
    );
  }

  return NextResponse.json(payload, { headers: EDGE_CACHE_HEADERS });
}
