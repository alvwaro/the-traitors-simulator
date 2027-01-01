-- ---------------------------------------------------------------------
-- Rivalidade Mortal: a mesa redonda em que os votos ficam entre dois nomes
--   É uma dinâmica do roteiro (shared/src/plan.ts), então não precisa de coluna nova. Como o roteiro não muda depois
--   que a temporada começa, as simuladas que ainda não terminaram ganham a dinâmica aqui, com a chance padrão.
--   As manuais não usam o roteiro, e as terminadas e publicadas ficam como foram jogadas.
-- ---------------------------------------------------------------------
UPDATE seasons
   SET plan = jsonb_set(plan, '{dynamics,RIVALRY}', '{"chance": 50}')
 WHERE mode <> 'MANUAL'
   AND status <> 'FINISHED'
   AND NOT (plan -> 'dynamics') ? 'RIVALRY';
