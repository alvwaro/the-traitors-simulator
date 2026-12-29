import { Panel } from '../../components/ui/Panel';
import type { SeasonHost } from '../../domain/models';
import { HostPicker } from './HostPicker';
import styles from './Hosts.module.css';

interface HostPanelProps {
  value: string | null;
  onChange: (id: string | null) => void;
  current?: SeasonHost | null;
  disabled?: boolean;
}

/** A caixa "Apresentação" da preparação da temporada. */
export function HostPanel(props: Readonly<HostPanelProps>) {
  return (
    <Panel title="Apresentação">
      <div className={styles.picker}>
        <p className={styles.intro}>
          Quem apresenta recebe todo mundo em frente ao castelo e conduz a escolha dos Traidores, fala por fala. Depois disso, só pontua os momentos.
        </p>
        <HostPicker {...props} />
      </div>
    </Panel>
  );
}
