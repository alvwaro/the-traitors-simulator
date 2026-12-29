import { useState } from 'react';
import { useServices } from '../../../app/services';
import { PageHeader } from '../../../components/layout/PageHeader';
import { PortraitGrid } from '../../../components/player/PortraitGrid';
import { Button } from '../../../components/ui/Button';
import { Panel } from '../../../components/ui/Panel';
import { EmptyState } from '../../../components/ui/States';
import type { Player, SeasonDetails } from '../../../domain/models';
import { useAction } from '../../../hooks/useAction';
import { formatMoney } from '../../../lib/format';
import { seasonModeLabel } from '../../../domain/labels';
import { HostPanel } from '../../hosts/HostPanel';
import { RelationshipsPanel } from '../../simulation/components/RelationshipsPanel';
import { isPlayable, planSummary, type PlanDraft } from '../plan/planDraft';
import { PlanPanel } from '../plan/PlanPanel';
import { RoomsPanel } from '../plan/RoomsPanel';
import { SaveStatus } from '../plan/SaveStatus';
import { useSavedPlan } from '../plan/useSavedPlan';
import { PlayerEditorModal } from './PlayerEditorModal';
import { ReservesPanel } from './ReservesPanel';
import { RecruitPanel } from './RecruitPanel';
import { SeasonSettingsPanel } from './SeasonSettingsPanel';
import styles from '../pages/Seasons.module.css';
import { fireAndForget } from '../../../lib/async';
import { MIN_PLAYERS_TO_START } from '../../../domain/rules';


interface SeasonSetupProps {
  season: SeasonDetails;
  onChanged: () => void;
}

export function SeasonSetup({ season, onChanged }: Readonly<SeasonSetupProps>) {
  const { game, seasons } = useServices();
  const [editing, setEditing] = useState<Player | null>(null);
  const plan = useSavedPlan(season);
  const start = useAction(() => game.start(season.id), { success: 'Os portões do castelo se abriram' });
  const saveReserves = useAction((reserveIds: string[]) => seasons.update(season.id, { reserveIds }), { success: 'Banco de personagens guardado' });
  const saveHost = useAction((hostId: string | null) => seasons.update(season.id, { hostId }), {
    success: (s) => (s.host ? `Apresentação: ${s.host.name}` : 'Temporada sem apresentador(a)'),
  });
  const simulated = season.mode !== 'MANUAL';
  const missing = whatIsMissing(season, plan.draft);

  async function handleStart() {
    // O roteiro é gravado aos poucos: o jogo só começa com a última mudança já gravada.
    if (simulated && !(await plan.flush())) return;
    if (await start.run()) onChanged();
  }

  return (
    <>
      <PageHeader
        title={season.name}
        lead={seasonLead(season, plan.draft)}
      />
      {/* O elenco em cima; "trazer jogadores" fica recolhido e as configurações vêm embaixo. */}
      <div className={styles.setup}>
        <Panel title="Elenco" actions={<span className={styles.summary}>{castCount(season.players.length)}</span>}>
          {season.players.length ? (
            <PortraitGrid items={season.players} caption={(p) => (p.isHuman ? 'Você' : null)} onToggle={(id) => setEditing(season.players.find((p) => p.id === id) ?? null)} />
          ) : (
            <EmptyState title="Nenhum jogador ainda" />
          )}
        </Panel>
        <RecruitPanel season={season} onChanged={onChanged} />
        {simulated && !!plan.draft.plan.dynamics.LATE_ARRIVAL && (
          <ReservesPanel
            value={season.reserveIds ?? []}
            castIds={new Set(season.players.map((p) => p.characterId))}
            onSave={async (ids) => {
              const saved = await saveReserves.run(ids);
              if (saved) onChanged();
              return !!saved;
            }}
          />
        )}
        <HostPanel value={season.host?.id ?? null} current={season.host} disabled={saveHost.pending} onChange={fireAndForget(async (id: string | null) => (await saveHost.run(id)) && onChanged())} />
        <SeasonSettingsPanel season={season} onChanged={onChanged} />
        {season.mode === 'PLAYER' && <RoomsPanel value={plan.draft} onChange={plan.change} status={<SaveStatus state={plan.state} />} />}
        {simulated && <PlanPanel value={plan.draft} onChange={plan.change} mode={season.mode} currency={season.currency} status={<SaveStatus state={plan.state} />} />}
        {season.mode === 'AUTOMATIC' && (
          <RelationshipsPanel seasonId={season.id} players={season.players} version={season.players} setup title="Relacionamentos iniciais" />
        )}
      </div>

      <div className={styles.startBar}>
        <div>
          <p className={styles.startText}>{missing ?? `${season.players.length} jogadores prontos`}</p>
        </div>
        <Button size="lg" pending={start.pending} disabled={missing !== null} onClick={fireAndForget(handleStart)}>
          Abrir os portões
        </Button>
      </div>

      <PlayerEditorModal seasonId={season.id} player={editing} onClose={() => setEditing(null)} onChanged={onChanged} />
    </>
  );
}

const castCount = (n: number) => (n === 1 ? '1 jogador' : `${n} jogadores`);

/** O que ainda falta para abrir os portões (null: nada). */
function whatIsMissing(season: SeasonDetails, { plan }: PlanDraft): string | null {
  if (season.players.length < MIN_PLAYERS_TO_START) return `Mínimo de ${MIN_PLAYERS_TO_START} jogadores`;
  if (season.mode !== 'MANUAL' && !isPlayable(plan)) return 'Falta escolher uma missão';
  return null;
}

/** Resumo da temporada no cabeçalho: modo, loucura, missões e dinâmicas (se simulada), elenco e prêmio inicial. */
function seasonLead(season: SeasonDetails, plan: PlanDraft): string {
  const mode = `Temporada ${seasonModeLabel[season.mode].toLowerCase()}`;
  const simulation = season.mode === 'MANUAL' ? '' : ` (loucura ${season.chaos}%, ${planSummary(plan, season.mode)})`;
  return `${mode}${simulation} · ${season.players.length} jogadores · prêmio inicial ${formatMoney(season.initialPrizePot, season.currency)}`;
}
