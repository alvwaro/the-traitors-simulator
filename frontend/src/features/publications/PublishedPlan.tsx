import { DYNAMICS } from '@traitors/shared';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { dynamicKindLabel } from '../../domain/labels';
import type { Edition, EditionsGuide, PublishedSeason } from '../../domain/models';
import { activeDynamics, byKind, chosenMissions, keepsShieldsSecret, missionCatalog, type ChosenMission } from '../seasons/plan/planDraft';
import styles from './PublishedSeason.module.css';

/** Como os escudos da missão aparecem, quando ela não segue a regra da temporada. */
function shieldsNote({ mission, shields }: ChosenMission): string {
  if (shields === 'SEASON') return '';
  if (shields === 'SECRET') return ' (escudos em segredo)';
  return keepsShieldsSecret(mission) ? ' (escudos que só o público vê)' : ' (escudos sempre expostos)';
}

/** As missões e as dinâmicas de uma temporada que não é igual à do programa: é o que recebe quem copiar. */
export function PublishedPlan({ season, edition, guide }: Readonly<{ season: PublishedSeason; edition: Edition; guide: EditionsGuide }>) {
  const catalog = useMemo(() => missionCatalog(guide), [guide]);
  const { plan, mode } = season;
  const finale = catalog.seasons.flatMap((s) => s.finales).find((m) => m.id === plan.finaleId);
  const facts = [
    {
      name: plan.shuffled ? 'Missões, em ordem sorteada' : 'Missões, na ordem',
      items: plan.missions ? chosenMissions(season, catalog).map((chosen) => chosen.mission.name + shieldsNote(chosen)) : ['As do programa'],
    },
    { name: 'Missão final', items: [finale?.name ?? 'A do programa'] },
    ...byKind(activeDynamics(plan, mode)).map(({ kind, keys }) => ({ name: dynamicKindLabel[kind], items: keys.map((key) => DYNAMICS[key].name) })),
  ];
  return (
    <section className={styles.edition} aria-label="Missões e dinâmicas">
      <h2 className={styles.sectionTitle}>Missões e dinâmicas</h2>
      <p className={styles.summary}>Parte de {edition.label}, com mudanças de quem criou.</p>
      <dl className={styles.twists}>
        {facts.map(({ name, items }) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{items.join(', ')}</dd>
          </div>
        ))}
      </dl>
      <Link to={`/guia/${edition.pool}`} className={styles.guideLink}>
        Ver a temporada do programa no guia
      </Link>
    </section>
  );
}
