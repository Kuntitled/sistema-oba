-- ============================================================
-- Sistema OBA — Fase 5: Preferências do Card Social do Blader (016)
-- 1) Adiciona coluna card_preferences JSONB em public.bladers
-- 2) Garante que seja sempre um objeto JSON válido
-- 3) Reafirma policy RLS de UPDATE próprio e adiciona trigger
--    guard_blader_self_update() impedindo alteração de campos
--    administrativos/imutáveis (id, user_id, is_active, created_at)
--    por usuários não-admins (lendo exclusivamente app_metadata.role).
-- ============================================================

-- ─── 1. Coluna card_preferences em public.bladers ────────────────────────────
ALTER TABLE public.bladers
  ADD COLUMN IF NOT EXISTS card_preferences JSONB NOT NULL DEFAULT '{}'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'bladers_card_preferences_object_check'
      AND conrelid = 'public.bladers'::regclass
  ) THEN
    ALTER TABLE public.bladers
      ADD CONSTRAINT bladers_card_preferences_object_check
      CHECK (jsonb_typeof(card_preferences) = 'object');
  END IF;
END $$;

COMMENT ON COLUMN public.bladers.card_preferences IS
  'Preferências de customização do Card Social do Blader (formato, tema, paleta de personagem, cor de destaque e toggles de estatísticas).';

-- ─── 2. Policy RLS de UPDATE próprio em public.bladers ───────────────────────
DROP POLICY IF EXISTS "blader can update own profile" ON public.bladers;
CREATE POLICY "blader can update own profile"
  ON public.bladers FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id AND is_active = true)
  WITH CHECK (auth.uid() = user_id AND is_active = true);

-- ─── 3. Trigger de proteção para campos imutáveis/administrativos ────────────
CREATE OR REPLACE FUNCTION public.guard_blader_self_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF NEW.id <> OLD.id THEN
      RAISE EXCEPTION 'Não é permitido alterar o identificador do Blader.';
    END IF;

    IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      RAISE EXCEPTION 'Não é permitido alterar o vínculo de conta do Blader.';
    END IF;

    IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
      RAISE EXCEPTION 'Apenas administradores podem alterar o status ativo do Blader.';
    END IF;

    IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Não é permitido alterar a data de criação do Blader.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_blader_self_update ON public.bladers;
CREATE TRIGGER trg_guard_blader_self_update
  BEFORE UPDATE ON public.bladers
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_blader_self_update();
