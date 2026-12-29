-- ---------------------------------------------------------------------
-- Atualização do Drama: apresentadores e o papel de quem joga
--   * hosts: quem recebe os jogadores e fala nas temporadas. É da biblioteca de quem criou, à parte
--     dos personagens. persona é o jeito de falar; as falas ficam no código (shared/src/hostScripts.ts).
--   * seasons.host: quem apresenta a temporada, uma cópia ({"id", "name", "imageUrl", "persona"}), como
--     a dos jogadores: apagar da biblioteca não tira de quem já está no ar. null = sem apresentador(a).
--   * seasons.human_role: no modo Jogador, o papel na escolha dos Traidores (sorteado, Fiel ou Traidor).
-- As temporadas já publicadas ficam sem apresentador(a) nas configurações copiáveis.
-- ---------------------------------------------------------------------
CREATE TABLE hosts (
    id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id   UUID        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name       VARCHAR(80) NOT NULL,
    image_url  TEXT        CHECK (image_url ~* '^https?://'),
    persona    VARCHAR(20) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX hosts_owner_idx ON hosts (owner_id);
CREATE UNIQUE INDEX hosts_owner_name_uq ON hosts (owner_id, lower(name));

ALTER TABLE seasons
    ADD COLUMN host       JSONB,
    ADD COLUMN human_role VARCHAR(10) NOT NULL DEFAULT 'RANDOM' CHECK (human_role IN ('RANDOM', 'FAITHFUL', 'TRAITOR'));

UPDATE publications
   SET season = season || '{"host": null}'::jsonb
 WHERE season IS NOT NULL;
