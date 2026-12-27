-- ---------------------------------------------------------------------
-- O Poder do Perdão (EUA, New Blood) e os cômodos do castelo (modo Jogador)
--   * pardon_power: a missão dos espantalhos sai uma vez na temporada simulada; quem juntar
--     mais ouro pode perdoar o(a) mais votado(a) da mesa redonda daquele dia (ninguém é banido).
--   * round_tables.pardoned_player_id: a mesa terminou num perdão (banished_player_id fica nulo).
--   * rooms: antes de conversar, o jogador escolhe um cômodo e só fala com quem estiver lá.
--     room_moves: quantas vezes pode trocar de cômodo em cada momento; room_hints: vê, antes de
--     entrar, quantas pessoas estão em cada cômodo e uma voz que dá para reconhecer da porta.
-- As temporadas já publicadas levam os padrões nas configurações copiáveis.
-- ---------------------------------------------------------------------
ALTER TABLE seasons
    ADD COLUMN pardon_power BOOLEAN  NOT NULL DEFAULT true,
    ADD COLUMN rooms        BOOLEAN  NOT NULL DEFAULT false,
    ADD COLUMN room_moves   SMALLINT NOT NULL DEFAULT 1 CHECK (room_moves BETWEEN 0 AND 5),
    ADD COLUMN room_hints   BOOLEAN  NOT NULL DEFAULT true;

ALTER TABLE round_tables
    ADD COLUMN pardoned_player_id UUID REFERENCES players (id),
    ADD CONSTRAINT round_tables_banished_or_pardoned_ck CHECK (banished_player_id IS NULL OR pardoned_player_id IS NULL);

UPDATE publications
   SET season = season || '{"pardon": true, "rooms": false, "roomMoves": 1, "roomHints": true}'::jsonb
 WHERE season IS NOT NULL;
