-- =============================================================================
-- Migration 015: Suporte oficial a Warning (penalidade) e Vitória por W.O.
-- 1. Amplia CHECK constraint de match_games.finish_type para aceitar 'warning'
-- 2. Adiciona coluna booleana matches.is_wo para registrar vitórias por W.O.
-- =============================================================================

-- 1. Atualizar constraint CHECK em public.match_games(finish_type)
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'match_games'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%finish_type%'
      AND con.conname <> 'match_games_valid_finish_points'
  LOOP
    EXECUTE format('ALTER TABLE public.match_games DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE public.match_games
  ADD CONSTRAINT match_games_finish_type_check
  CHECK (finish_type IN ('spin', 'over', 'burst', 'xtreme', 'warning', 'draw'));

COMMENT ON COLUMN public.match_games.finish_type IS
  'Tipo de pontuação do lance: spin (+1), over (+2), burst (+2), xtreme (+3), warning (+1 por 2 faltas no mesmo lançamento) ou draw (0).';

-- 2. Adicionar coluna is_wo em public.matches
ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS is_wo BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.matches.is_wo IS
  'Indica se a partida foi encerrada por W.O. (walkover) com placar administrativo (ex.: 4x0).';
