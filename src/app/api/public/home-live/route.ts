import { NextResponse } from "next/server";
import { getPublicHomeLivePayload } from "@/lib/services/public-live";

const EDGE_CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=10, stale-while-revalidate=20",
};

export async function GET() {
  const payload = await getPublicHomeLivePayload();
  return NextResponse.json(payload, { headers: EDGE_CACHE_HEADERS });
}
