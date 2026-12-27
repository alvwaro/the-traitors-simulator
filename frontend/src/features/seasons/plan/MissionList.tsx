import { givesShields, type SeasonPlan, type ShieldReveal } from '@traitors/shared';
import { useState } from 'react';
import { Button, IconButton } from '../../../components/ui/Button';
import { Check, Field, Select } from '../../../components/ui/Form';
import { DownIcon, PlusIcon, RemoveIcon, ShieldIcon, UpIcon } from '../../../components/ui/Icons';
import { EmptyState } from '../../../components/ui/States';
import { missionPoolLabel } from '../../../domain/labels';
import { cx } from '../../../lib/cx';
import { plural } from '../../../lib/text';
import { Explained } from './Explained';
import { MissionCatalogModal } from './MissionCatalogModal';
import { missionMeta } from './missionMeta';
import { chosenMissions, followsProgram, moved, programPlan, shieldOptions, toggleMission, withMissions, type ChosenMission, type MissionCatalog, type PlanDraft } from './planDraft';
import { focusNextRow } from './rows';
import styles from './Plan.module.css';

/** Uma lista longa (a base misturada tem mais de 40 missões) começa recolhida, com as primeiras à vista. */
const LONG_LIST = 16;
const SHOWN_AT_FIRST = 12;

/** O que perguntar antes de trocar a lista inteira. */
export interface ReplaceQuestion {
  title: string;
  text: string;
  confirmLabel: string;
  danger?: boolean;
}

interface MissionListProps {
  draft: PlanDraft;
  catalog: MissionCatalog;
  /** A moeda da temporada. */
  currency: string;
  onChange: (draft: PlanDraft) => void;
  /** Troca a lista inteira de uma vez (pergunta antes, se houver algo montado à mão). */
  onReplace: (next: PlanDraft, question: ReplaceQuestion) => void;
}

/** As missões da temporada, uma a uma: a ordem, os escudos de cada uma e a do último dia. */
export function MissionList({ draft, catalog, currency, onChange, onReplace }: Readonly<MissionListProps>) {
  const [adding, setAdding] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const { plan, missionPool } = draft;
  const missions = chosenMissions(draft, catalog);
  const shown = expanded || missions.length <= LONG_LIST ? missions : missions.slice(0, SHOWN_AT_FIRST);

  const set = (next: ChosenMission[]) => onChange(withMissions(draft, catalog, next));
  const setPlan = (changes: Partial<SeasonPlan>) => onChange({ ...draft, plan: { ...plan, ...changes } });

  function move(from: number, to: number) {
    // Passou do fim da parte à vista: mostra o resto, para a missão não sumir da tela.
    if (to >= shown.length) setExpanded(true);
    setAnnouncement(`${missions[from].mission.name}: posição ${to + 1} de ${missions.length}`);
    set(moved(missions, from, to));
  }

  return (
    <section className={styles.section} aria-label="Missões" data-rows>
      <header className={styles.head}>
        <div>
          <h3 className={styles.title}>Missões</h3>
          {missions.length > 0 && (
            <p className={styles.note}>
              {plural(missions.length, 'missão', 'missões')}
              {plan.shuffled ? ', em ordem sorteada' : ', nesta ordem'}. Se o jogo durar mais que a lista, elas voltam como revanche.
            </p>
          )}
        </div>
        <Button variant="ghost" onClick={() => setAdding(true)} data-add>
          <PlusIcon />
          Adicionar missão
        </Button>
      </header>

      <div className={styles.tools}>
        <Check label="Sortear a ordem" checked={plan.shuffled} onChange={(e) => setPlan({ shuffled: e.target.checked })} />
        <div className={styles.bulk}>
          <Button
            variant="quiet"
            size="sm"
            inactive={!missions.length}
            onClick={() =>
              onReplace(
                { ...draft, plan: { ...plan, missions: [] } },
                { title: 'Tirar todas as missões?', text: 'A lista que você montou some, para começar do zero e adicionar uma por uma.', confirmLabel: 'Tirar todas', danger: true },
              )
            }
          >
            Tirar todas
          </Button>
          <Button
            variant="quiet"
            size="sm"
            inactive={followsProgram(draft)}
            onClick={() =>
              onReplace(
                { ...draft, plan: { ...programPlan(missionPool).plan, dynamics: plan.dynamics } },
                {
                  title: 'Voltar às missões do programa?',
                  text: `As missões, a ordem e a final que você montou dão lugar às de "${missionPoolLabel[missionPool]}". As dinâmicas não mudam.`,
                  confirmLabel: 'Voltar às do programa',
                },
              )
            }
          >
            Voltar às do programa
          </Button>
        </div>
      </div>

      {missions.length ? (
        <ol className={styles.rows}>
          {shown.map((chosen, i) => (
            <MissionRow
              key={chosen.mission.id}
              {...chosen}
              currency={currency}
              shieldChoices={shieldOptions(chosen.mission, plan.dynamics)}
              onShields={(shields) => set(missions.map((c) => (c === chosen ? { ...c, shields } : c)))}
              onRemove={() => set(toggleMission(missions, chosen.mission))}
              order={plan.shuffled ? null : { place: i + 1, last: i === missions.length - 1, onMove: (step) => move(i, i + step) }}
            />
          ))}
        </ol>
      ) : (
        <EmptyState title="Nenhuma missão na lista">Adicione pelo menos uma: sem missão, a temporada não pode começar.</EmptyState>
      )}
      <p className="visually-hidden" aria-live="polite">
        {announcement}
      </p>
      {missions.length > LONG_LIST && (
        <Button variant="ghost" size="sm" className={styles.more} aria-expanded={expanded} onClick={() => setExpanded((e) => !e)}>
          {expanded ? `Mostrar só as ${SHOWN_AT_FIRST} primeiras` : `Mostrar as ${missions.length} missões`}
        </Button>
      )}

      <FinaleField draft={draft} catalog={catalog} onChange={(finaleId) => setPlan({ finaleId })} />

      <MissionCatalogModal
        open={adding}
        catalog={catalog}
        chosen={new Set(missions.map((c) => c.mission.id))}
        currency={currency}
        onToggle={(mission) => {
          // A nova vai para o fim: com a lista recolhida, ela ficaria escondida.
          setExpanded(true);
          set(toggleMission(missions, mission));
        }}
        onClose={() => setAdding(false)}
      />
    </section>
  );
}

interface MissionRowProps extends ChosenMission {
  currency: string;
  shieldChoices: { value: ShieldReveal; label: string }[];
  onShields: (shields: ShieldReveal) => void;
  onRemove: () => void;
  /** A posição na lista e como mudá-la (null: a ordem é sorteada). */
  order: { place: number; last: boolean; onMove: (step: 1 | -1) => void } | null;
}

function MissionRow({ mission, shields, currency, shieldChoices, onShields, onRemove, order }: Readonly<MissionRowProps>) {
  const { name, origin, description, effects } = mission;
  return (
    <li className={cx(styles.row, order && styles.ordered)}>
      {order && (
        <span className={styles.number} aria-hidden="true">
          {order.place}
        </span>
      )}
      <Explained name={name} line={`${origin} · ${missionMeta(mission, currency, effects.filter((e) => !givesShields([e])))}`}>
        {description}
      </Explained>
      {givesShields(effects) ? (
        <div className={styles.shields}>
          <ShieldIcon />
          <Select value={shields} onChange={(e) => onShields(e.target.value as ShieldReveal)} aria-label={`Escudos de ${name}`}>
            {shieldChoices.map((choice) => (
              <option key={choice.value} value={choice.value}>
                {choice.label}
              </option>
            ))}
          </Select>
        </div>
      ) : (
        <p className={styles.noShields}>Não dá escudo</p>
      )}
      {order && (
        <div className={styles.moves}>
          <IconButton label={`Subir ${name}`} inactive={order.place === 1} onClick={() => order.onMove(-1)}>
            <UpIcon />
          </IconButton>
          <IconButton label={`Descer ${name}`} inactive={order.last} onClick={() => order.onMove(1)}>
            <DownIcon />
          </IconButton>
        </div>
      )}
      <IconButton
        label={`Tirar ${name}`}
        data-remove
        onClick={(e) => {
          focusNextRow(e.currentTarget);
          onRemove();
        }}
      >
        <RemoveIcon />
      </IconButton>
    </li>
  );
}

/** A missão do último dia: a da temporada do programa ou uma escolhida. */
function FinaleField({ draft: { plan, missionPool }, catalog, onChange }: Readonly<{ draft: PlanDraft; catalog: MissionCatalog; onChange: (finaleId: string | null) => void }>) {
  const program = catalog.programs.get(missionPool)?.finales ?? [];
  const own = program.length === 1 ? program[0] : null;
  const others = catalog.seasons.flatMap((season) => season.finales).filter((m) => m.id !== own?.id);
  return (
    <Field label="Missão final" className={styles.finale} hint="A última do jogo, quando a reta final já começou.">
      {(id) => (
        <Select id={id} value={plan.finaleId ?? ''} onChange={(e) => onChange(e.target.value || null)}>
          <option value="">{own ? `A do programa: ${own.name}` : 'Sorteada entre as do programa'}</option>
          {others.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} ({m.origin})
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}
