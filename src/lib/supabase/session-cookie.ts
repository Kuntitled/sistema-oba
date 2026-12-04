import * as React from "react";
import { cookies } from "next/headers";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export interface CookieLike {
  name: string;
  value?: string;
}

/**
 * Verifica se existe cookie de sessão do Supabase (`sb-*-auth-token*`) antes de
 * instanciar cliente Auth ou bater no servidor GoTrue.
 */
export function hasSupabaseAuthCookie(
  cookieList: ReadonlyArray<CookieLike>
): boolean {
  return cookieList.some(
    (c) =>
      c.name.startsWith("sb-") &&
      c.name.includes("-auth-token") &&
      Boolean(c.value && c.value.length > 0)
  );
}

/**
 * Leitura leve de sessão para rotas públicas de leitura (ex: Navbar / SSR público):
 * - Visitantes anônimos sem cookie `sb-*`: 0 requisições ao Supabase Auth.
 * - Visitantes logados: usa `getSession()` (leitura local do JWT) e memoização
 *   por requisição via `React.cache` para evitar chamadas repetidas entre Layout e Page.
 *
 * Rotas protegidas (`/admin/**`, `/meu-painel`) e Server Actions mutáveis continuam
 * usando validação estrita via `supabase.auth.getUser()`.
 */
export const getPublicSessionUser = React.cache(
  async (): Promise<User | null> => {
    try {
      const cookieStore = await cookies();
      if (!hasSupabaseAuthCookie(cookieStore.getAll())) {
        return null;
      }

      const supabase = await createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      return session?.user ?? null;
    } catch {
      return null;
    }
  }
);
