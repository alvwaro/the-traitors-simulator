-- ---------------------------------------------------------------------
-- O banco de personagens da temporada (dinâmica Convidado Surpresa)
--   * seasons.reserve_ids: personagens da biblioteca que não começam no elenco; quem entra no
--     meio do jogo é sorteado daqui. Sem chave estrangeira: personagem apagado sai do sorteio.
-- ---------------------------------------------------------------------
ALTER TABLE seasons
    ADD COLUMN reserve_ids UUID[] NOT NULL DEFAULT '{}';
