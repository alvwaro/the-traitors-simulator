import { dynamicsInMode } from '@traitors/shared';
import { useId, useMemo, useState, type SubmitEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useServices } from '../../../app/services';
import { PageHeader } from '../../../components/layout/PageHeader';
import { PortraitGrid, toggleIn } from '../../../components/player/PortraitGrid';
import { Button } from '../../../components/ui/Button';
import { Field, Input, Select } from '../../../components/ui/Form';
import { Panel } from '../../../components/ui/Panel';
import { EmptyState, ErrorState, Loading } from '../../../components/ui/States';
import { useAction } from '../../../hooks/useAction';
import { useResource } from '../../../hooks/useResource';
import type { CreateSeasonInput } from '../../../services/api/SeasonService';
import type { HumanRole, SeasonMode } from '../../../domain/enums';
import { HostPanel } from '../../hosts/HostPanel';
import { ModePicker } from '../components/ModePicker';
import { ChaosField, DEFAULT_DISPLAY, DisplayFields, type DisplayDraft } from '../components/SimulationFields';
import { LibraryPicker } from '../components/LibraryPicker';
import { PlayerFields, RoleField, type PlayerDraft } from '../components/PlayerFields';
import { PrizeFields, type PrizeDraft } from '../components/PrizeFields';
import { isPlayable, programPlan, type PlanDraft } from '../plan/planDraft';
import { PlanPanel } from '../plan/PlanPanel';
import { RoomsPanel } from '../plan/RoomsPanel';
import { ReservesPanel } from '../components/ReservesPanel';
import styles from './Seasons.module.css';
import { fireAndForget } from '../../../lib/async';
import { plural } from '../../../lib/text';

export function NewSeasonPage() {
  const services = useServices();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const casts = useResource(() => services.casts.list(), []);

  const [name, setName] = useState('');
  const [prize, setPrize] = useState<PrizeDraft>({ currency: 'BRL', initialPrizePot: '0', maxPrizePot: '' });
  const [castId, setCastId] = useState(params.get('cast') ?? '');
  const [extraIds, setExtraIds] = useState<string[]>([]);
  const [mode, setMode] = useState<SeasonMode>('MANUAL');
  const [chaos, setChaos] = useState(0);
  const [plan, setPlan] = useState<PlanDraft>(() => programPlan('US_S3'));
  const [me, setMe] = useState<PlayerDraft>({ name: '', imageUrl: '', interactionLimit: 3 });
  const [role, setRole] = useState<HumanRole>('RANDOM');
  const [hostId, setHostId] = useState<string | null>(null);
  const [display, setDisplay] = useState<DisplayDraft>(DEFAULT_DISPLAY);
  const [reserveIds, setReserveIds] = useState<string[]>([]);
  const [showExtras, setShowExtras] = useState(false);
  const extrasId = useId();

  const create = useAction((input: CreateSeasonInput) => services.seasons.create(input), { success: (s) => `${s.name} criada com ${s.players.length} jogadores` });

  const castMembers = useMemo(() => new Set(casts.data?.find((c) => c.id === castId)?.characterIds ?? []), [casts.data, castId]);
  const chosenExtras = extraIds.filter((id) => !castMembers.has(id)).length;
  const total = castMembers.size + extraIds.filter((id) => !castMembers.has(id)).length + (mode === 'PLAYER' ? 1 : 0);

  const summoned = plural(total, 'jogador convocado', 'jogadores convocados');
  const hasLateArrival = mode !== 'MANUAL' && !!plan.plan.dynamics.LATE_ARRIVAL;
  const inCast = useMemo(() => new Set<string | null>([...castMembers, ...extraIds]), [castMembers, extraIds]);
  const noMissions = mode !== 'MANUAL' && !isPlayable(plan.plan);

  async function handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    const season = await create.run({
      name: name.trim(),
      mode,
      ...(mode !== 'MANUAL'
        ? {
            chaos,
            missionPool: plan.missionPool,
            plan: { ...plan.plan, dynamics: dynamicsInMode(plan.plan.dynamics, mode) },
            showPhrases: display.showPhrases,
            ...(hasLateArrival ? { reserveIds: reserveIds.filter((id) => !inCast.has(id)) } : {}),
            drama: mode === 'PLAYER' && display.drama,
          }
        : {}),
      hostId,
      ...(mode === 'PLAYER' ? { interactionLimit: me.interactionLimit, humanRole: role, human: { name: me.name.trim(), imageUrl: me.imageUrl.trim() || null } } : {}),
      currency: prize.currency,
      initialPrizePot: Number(prize.initialPrizePot || 0),
      maxPrizePot: prize.maxPrizePot ? Number(prize.maxPrizePot) : null,
      castId: castId || null,
      characterIds: extraIds.filter((id) => !castMembers.has(id)),
    });
    if (season) void navigate(`/temporadas/${season.id}`);
  }

  if (casts.error) return <ErrorState error={casts.error} />;
  if (!casts.data) return <Loading />;

  return (
    <form onSubmit={fireAndForget(handleSubmit)}>
      <PageHeader
        title="Nova temporada"
      />
      {/* O elenco em cima (os avulsos ficam recolhidos) e as configurações embaixo. */}
      <div className={styles.setup}>
        <Panel title="Elenco" actions={<span className={styles.summary}>{summoned}</span>}>
          <div className={styles.formStack}>
            <Field label="Cast salvo">
              {(id) => (
                <Select id={id} value={castId} onChange={(e) => setCastId(e.target.value)}>
                  <option value="">Nenhum (escolher avulsos)</option>
                  {casts.data!.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.characters.length})
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            {castId && <PortraitGrid items={casts.data.find((c) => c.id === castId)?.characters ?? []} size="sm" />}

            <div className={styles.toggleRow}>
              <p className={styles.summary}>
                Personagens avulsos da biblioteca{chosenExtras ? ` · ${chosenExtras} ${chosenExtras === 1 ? 'escolhido' : 'escolhidos'}` : ''}
              </p>
              <Button type="button" variant="ghost" size="sm" aria-expanded={showExtras} aria-controls={extrasId} onClick={() => setShowExtras((v) => !v)}>
                {showExtras ? 'Esconder' : 'Ver personagens'}
              </Button>
            </div>
            {showExtras && (
              <div id={extrasId}>
                <Extras castMembers={castMembers} selectedIds={extraIds} onToggle={(id) => setExtraIds((list) => toggleIn(list, id))} />
              </div>
            )}
          </div>
        </Panel>

        {hasLateArrival && (
          <ReservesPanel
            value={reserveIds}
            castIds={inCast}
            onSave={(ids) => {
              setReserveIds(ids);
              return true;
            }}
          />
        )}

        <HostPanel value={hostId} onChange={setHostId} />

        <Panel title="Configurações da temporada">
          <div className={styles.formStack}>
            <Field label="Nome">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} placeholder="Ex.: Temporada I" />}</Field>
            <ModePicker value={mode} onChange={setMode} />
            {mode === 'PLAYER' && <RoleField value={role} onChange={setRole} players={total} />}
            {mode !== 'MANUAL' && (
              <div className={styles.options}>
                {mode === 'PLAYER' && <PlayerFields value={me} onChange={setMe} />}
                <ChaosField value={chaos} onChange={setChaos} />
                <DisplayFields value={display} onChange={setDisplay} playerMode={mode === 'PLAYER'} />
              </div>
            )}
            <PrizeFields value={prize} onChange={setPrize} />
          </div>
        </Panel>

        {mode === 'PLAYER' && <RoomsPanel value={plan} onChange={setPlan} />}

        {mode !== 'MANUAL' && <PlanPanel value={plan} onChange={setPlan} mode={mode} currency={prize.currency} collapsible />}
      </div>

      <div className={styles.startBar}>
        <p className={styles.startText}>{noMissions ? 'Falta escolher uma missão' : summoned}</p>
        <Button type="submit" size="lg" pending={create.pending} disabled={!name.trim() || (mode === 'PLAYER' && !me.name.trim()) || noMissions}>
          Criar temporada
        </Button>
      </div>
    </form>
  );
}

/** Os personagens da biblioteca fora do cast escolhido (a lista só é carregada quando o usuário abre). */
function Extras({ castMembers, selectedIds, onToggle }: Readonly<{ castMembers: ReadonlySet<string>; selectedIds: string[]; onToggle: (id: string) => void }>) {
  const { characters } = useServices();
  const library = useResource(() => characters.list(), []);
  if (library.error) return <ErrorState error={library.error} onRetry={library.reload} />;
  if (!library.data) return <Loading label="Abrindo a galeria" />;
  const extras = library.data.filter((c) => !castMembers.has(c.id));
  if (!extras.length) return <EmptyState title="Nenhum personagem avulso disponível" />;
  return <LibraryPicker items={extras} selectedIds={selectedIds} onToggle={onToggle} />;
}
