-- ---------------------------------------------------------------------
-- O roteiro da temporada: missões e dinâmicas como itens dela
--   * seasons.plan junta num lugar só o que estava espalhado em várias colunas:
--       - missions:  as missões, uma a uma, na ordem ([{"missionId", "shields"}]); null = as da
--                    temporada do programa em mission_pool, que passa a ser a base do roteiro;
--       - shuffled:  a ordem é sorteada (uma vez por temporada);
--       - finaleId:  a missão do último dia; null = a da base;
--       - dynamics:  poderes, reviravoltas e acontecimentos ligados, cada um com os seus ajustes
--                    ({"PARDON": {}, "ROOMS": {"moves": 1, "hints": true}}).
--     Dinâmica ou ajuste novo entra no registro (shared/src/plan.ts), sem coluna nova.
--   * O Vidente e os caixões vinham sempre com a temporada do programa; a tentação, os segredos
--     e a confissão, com qualquer uma. Agora também são itens do roteiro: as temporadas que já
--     existem ficam com exatamente o que tinham.
-- ---------------------------------------------------------------------

-- As configurações antigas viram o roteiro equivalente. Só para esta migração.
CREATE FUNCTION pg_temp.season_plan(pool TEXT, withdrawals BOOLEAN, hidden_chance INT, pardon BOOLEAN, rooms BOOLEAN, room_moves INT, room_hints BOOLEAN)
RETURNS JSONB LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_build_object(
    'missions', NULL,
    'shuffled', pool = 'MIX',
    'finaleId', NULL,
    'dynamics',
      '{"TEMPTATION": {}, "SECRET_BONDS": {}, "CONFESSION": {}}'::jsonb
      || CASE WHEN pool IN ('US_S3', 'UK_S3', 'MIX') THEN '{"SEER": {}}'::jsonb ELSE '{}' END
      || CASE WHEN pool IN ('US_S3', 'MIX') THEN '{"COFFINS": {}}'::jsonb ELSE '{}' END
      || CASE WHEN pardon THEN '{"PARDON": {}}'::jsonb ELSE '{}' END
      || CASE WHEN withdrawals THEN '{"WITHDRAWALS": {}}'::jsonb ELSE '{}' END
      -- A chance agora vai de 5% a 100% (0% é não ter a dinâmica).
      || CASE WHEN hidden_chance > 0 THEN jsonb_build_object('HIDDEN_SHIELDS', jsonb_build_object('chance', greatest(hidden_chance, 5))) ELSE '{}' END
      || CASE WHEN rooms THEN jsonb_build_object('ROOMS', jsonb_build_object('moves', room_moves, 'hints', room_hints)) ELSE '{}' END)
$$;

ALTER TABLE seasons ADD COLUMN plan JSONB;

UPDATE seasons
   SET plan = pg_temp.season_plan(mission_pool, allow_withdrawals, hidden_shield_chance, pardon_power, rooms, room_moves, room_hints);

ALTER TABLE seasons
    ALTER COLUMN plan SET NOT NULL,
    DROP COLUMN allow_withdrawals,
    DROP COLUMN hidden_shield_chance,
    DROP COLUMN pardon_power,
    DROP COLUMN rooms,
    DROP COLUMN room_moves,
    DROP COLUMN room_hints;

-- As temporadas já publicadas levam o mesmo roteiro nas configurações copiáveis.
UPDATE publications
   SET season = (season - ARRAY['withdrawals', 'hiddenShieldChance', 'pardon', 'rooms', 'roomMoves', 'roomHints'])
       || jsonb_build_object('plan', pg_temp.season_plan(
            season->>'missionPool',
            coalesce((season->>'withdrawals')::boolean, true),
            coalesce((season->>'hiddenShieldChance')::int, 0),
            coalesce((season->>'pardon')::boolean, true),
            coalesce((season->>'rooms')::boolean, false),
            coalesce((season->>'roomMoves')::int, 1),
            coalesce((season->>'roomHints')::boolean, true)))
 WHERE season IS NOT NULL;
