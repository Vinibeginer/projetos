-- ═══════════════════════════════════════════════════════════════
--  0016 — Valor do terreno separado do teto da operação
--
--  obras.orcamento = teto total da operação (terreno + construção)
--  obras.terreno   = parte do teto usada na aquisição do terreno
--  construção      = orcamento − terreno   (base do avanço físico)
--  obras.base_obra = quanto a CAIXA libera para a construção (base
--                    das medições: % da PLS × base_obra)
--  A diferença construção − base_obra é recurso próprio na construção.
-- ═══════════════════════════════════════════════════════════════

alter table public.obras add column if not exists terreno numeric(14,2) not null default 0;

-- obra original: teto R$ 495.000 = terreno R$ 81.600 + construção R$ 413.400
update public.obras set terreno = 81600 where detalhes_fixos and terreno = 0;

select tag, orcamento, terreno, orcamento - terreno as construcao, base_obra,
       orcamento - terreno - base_obra as proprio_na_construcao
from public.obras where detalhes_fixos;
