-- ---------------------------------------------------------------------
-- Baús do Acaso: o desempate quando o empate persiste na revotação.
--   * um baú para cada empatado, na ordem das cores (0 = cinza-azulado, 1 = vinho, 2 = dourado,
--     3 = esmeralda, 4 = ametista, 5 = grafite e, passando disso, outras cores);
--   * todos guardam um escudo, menos um, que está vazio: quem ficou com ele é o banido da mesa.
-- O escudo vale só para esse desempate (não é uma recompensa de missão e não protege de nada depois).
-- ---------------------------------------------------------------------
CREATE TABLE round_table_chests (
    id             UUID     PRIMARY KEY DEFAULT gen_random_uuid(),
    round_table_id UUID     NOT NULL REFERENCES round_tables (id) ON DELETE CASCADE,
    chest          SMALLINT NOT NULL CHECK (chest >= 0),
    player_id      UUID     NOT NULL REFERENCES players (id) ON DELETE CASCADE,
    empty          BOOLEAN  NOT NULL DEFAULT false,

    CONSTRAINT round_table_chests_one_per_color_uq UNIQUE (round_table_id, chest),
    CONSTRAINT round_table_chests_one_per_player_uq UNIQUE (round_table_id, player_id)
);

-- No máximo um baú vazio por mesa.
CREATE UNIQUE INDEX round_table_chests_one_empty_uq ON round_table_chests (round_table_id) WHERE empty;
