import { updateSession } from "@/lib/supabase/proxy";
import type { NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Aplica o proxy em todas as rotas exceto:
     * - _next/static (assets estáticos)
     * - _next/image (otimização de imagem)
     * - favicon.ico, robots.txt, sitemap.xml, manifest, icons, images
     * - APIs públicas cacheadas ou abertas (/api/public, /api/stats, /api/bladers)
     * - Arquivos públicos com extensão conhecida
     */
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|manifest|icons|images|api/public|api/stats|api/bladers|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
