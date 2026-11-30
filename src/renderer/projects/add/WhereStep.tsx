import type { DockerInfo, WhereCard, WhereInfo, WizardCardKind } from '../../../shared/add-project';
import {
  choiceWithDefaults,
  containerChoices,
  dockerChoices,
  distributionsFirst,
  type WhereChoice,
} from './view';

export interface WhereStepProps {
  /** The Where facts, or null while they load. */
  where: WhereInfo | null;
  /** True when the facts could not be read. */
  whereFailed: boolean;
  /** The four cards, from whereCards. Empty while the facts load. */
  cards: WhereCard[];
  /** The Docker detection for the chosen Docker host, or null while it is looked for (D44). */
  docker: DockerInfo | null;
  choice: WhereChoice;
  onChoice: (next: WhereChoice) => void;
  /** The Docker host changed: the detection runs again for it (only when asked). */
  onDockerHost: (value: string) => void;
}

/** The Where step (Design §3): four radio cards, and the selects under the chosen one. */
export function WhereStep({
  where,
  whereFailed,
  cards,
  docker,
  choice,
  onChoice,
  onDockerHost,
}: WhereStepProps) {
  if (whereFailed) {
    return (
      <p role="alert" className="add-alert">
        The places could not be read, so none can be picked yet.
      </p>
    );
  }
  if (where === null) {
    return <p className="add-muted">Looking at this computer…</p>;
  }

  function pick(kind: WizardCardKind) {
    onChoice(choiceWithDefaults({ ...choice, kind }, where));
  }

  const chosen = choice.kind;
  const trustedServers = where.servers.filter((server) => server.trusted);

  return (
    <div className="add-where">
      <fieldset className="add-cards">
        <legend className="sr-only">Where the code lives</legend>
        {cards.map((card) => {
          const selected = chosen === card.kind;
          const classes = [
            'add-card',
            selected ? 'add-card--selected' : '',
            card.available ? '' : 'add-card--unavailable',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <label key={card.kind} className={classes}>
              <span className="add-card__head">
                <input
                  type="radio"
                  name="add-where"
                  value={card.kind}
                  checked={selected}
                  disabled={!card.available}
                  title={card.available ? undefined : card.detail}
                  onChange={() => pick(card.kind)}
                />
                <span className="add-card__title">{card.title}</span>
              </span>
              <span className="add-card__line">{card.line}</span>
              <span className={`add-card__detail add-card__detail--${card.tone}`}>
                {card.detail}
              </span>
            </label>
          );
        })}
      </fieldset>

      {chosen === 'wsl' && where.wsl.installed ? (
        <label className="add-field">
          Linux distribution
          <select
            className="add-input"
            value={choice.distribution}
            onChange={(event) => onChoice({ ...choice, distribution: event.target.value })}
          >
            {distributionsFirst(where).map((distribution) => (
              <option key={distribution.name} value={distribution.name}>
                {distribution.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {chosen === 'ssh' ? (
        <label className="add-field">
          Server
          <select
            className="add-input"
            value={choice.server}
            onChange={(event) => onChoice({ ...choice, server: event.target.value })}
          >
            {trustedServers.map((server) => (
              <option key={server.id} value={server.id}>
                {server.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {chosen === 'container' ? (
        <div className="add-container">
          <label className="add-field">
            Docker
            <select
              className="add-input"
              value={choice.dockerHost}
              onChange={(event) => {
                onChoice({ ...choice, dockerHost: event.target.value, container: '' });
                onDockerHost(event.target.value);
              }}
            >
              {dockerChoices(where).map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          {docker === null ? (
            <p className="add-muted">Looking for Docker…</p>
          ) : (
            <label className="add-field">
              Container
              <select
                className="add-input"
                value={choice.container}
                onChange={(event) => onChoice({ ...choice, container: event.target.value })}
              >
                <option value="">Choose a container</option>
                {containerChoices(docker).map((item) => (
                  <option
                    key={item.value}
                    value={item.value}
                    disabled={item.disabled}
                    title={item.title}
                  >
                    {item.disabled ? `${item.label} (${item.title})` : item.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      ) : null}
    </div>
  );
}
