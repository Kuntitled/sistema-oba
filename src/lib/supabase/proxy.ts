import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  getRequestIsHttps,
  getRequestOrigin,
} from "@/lib/supabase/route-cookies";
import { hasSupabaseAuthCookie } from "@/lib/supabase/session-cookie";
import {
  canRoleAccessPath,
  getDefaultHomeForRole,
  getUserRoleFromUser,
} from "@/lib/auth-roles";

function isPublicApiPath(pathname: string): boolean {
  if (
    pathname.startsWith("/api/public/") ||
    pathname.startsWith("/api/stats/") ||
    pathname.startsWith("/api/bladers/")
  ) {
    return true;
  }
  return /^\/api\/torneios\/[^/]+\/live-combo-labels$/.test(pathname);
}

function requiresStrictAuthVerification(pathname: string): boolean {
  return (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/meu-painel") ||
    pathname.startsWith("/auth")
  );
}

/**
 * Atualiza e valida a sessão do Supabase apenas onde necessário.
 * Rotas públicas de leitura e APIs públicas não disparam `supabase.auth.getUser()`.
 */
export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // APIs públicas e rotas que não exigem autenticação não tocam no servidor Auth
  if (isPublicApiPath(pathname) || !requiresStrictAuthVerification(pathname)) {
    return NextResponse.next({ request });
  }

  const hasAuthCookie = hasSupabaseAuthCookie(request.cookies.getAll());
  const origin = getRequestOrigin(request);

  // Visitantes sem cookie de sessão em rotas protegidas são redirecionados sem bater no GoTrue
  if (
    !hasAuthCookie &&
    (pathname.startsWith("/meu-painel") || pathname.startsWith("/admin"))
  ) {
    const url = new URL("/auth/login", origin);
    url.searchParams.set(
      "next",
      pathname.startsWith("/meu-painel") ? "/meu-painel" : pathname
    );
    return NextResponse.redirect(url);
  }

  // Em /auth/* sem cookie de sessão (ex: /auth/login para anônimo), evita chamada ao Auth
  if (!hasAuthCookie && pathname.startsWith("/auth")) {
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });
  const isHttps = getRequestIsHttps(request);

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, {
              ...options,
              path: options?.path ?? "/",
              sameSite: options?.sameSite ?? "lax",
              secure: isHttps,
            })
          );
        },
      },
    }
  );

  // IMPORTANTE: Não escreva lógica entre createServerClient e getUser().
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Protege /meu-painel — exige autenticação (qualquer Blader ou Admin)
  if (!user && pathname.startsWith("/meu-painel")) {
    const url = new URL("/auth/login", origin);
    url.searchParams.set("next", "/meu-painel");
    return NextResponse.redirect(url);
  }

  // Protege todas as rotas /admin — redireciona para login se não autenticado
  if (!user && pathname.startsWith("/admin")) {
    const url = new URL("/auth/login", origin);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  // Verifica papel (admin ou judge apenas em arenas) para acesso às rotas /admin
  if (user && pathname.startsWith("/admin")) {
    const role = getUserRoleFromUser(user);
    if (!canRoleAccessPath(role, pathname)) {
      return NextResponse.redirect(
        new URL(getDefaultHomeForRole(role), origin)
      );
    }
  }

  return supabaseResponse;
}
