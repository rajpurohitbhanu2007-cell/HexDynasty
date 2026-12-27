import type { ActiveEventCard, Character, Dynasty, EventChoice, House, Title } from '../game/types';
import { RulerPortrait } from './RulerPortrait';

interface EventModalProps {
  event: ActiveEventCard;
  dynastyName: string;
  character?: Character | null;
  dynasty?: Dynasty | null;
  house?: House | null;
  primaryTitle?: Title | null;
  onChoose: (choice: EventChoice) => void;
}

const CATEGORY_LABEL: Record<ActiveEventCard['category'], string> = {
  unrest: 'Peasant Unrest',
  wedding: 'Royal Feast',
  raid: 'Border Raid',
  trade: 'Guild Charter',
  intrigue: 'Court Intrigue',
  faction: 'Faction Crisis',
};

export function EventModal({
  event,
  dynastyName,
  character,
  dynasty,
  house,
  primaryTitle,
  onChoose,
}: EventModalProps) {
  return (
    <div className="modal-backdrop" style={{ zIndex: 120 }}>
      <div className="event-modal">
        <div className="event-header">
          <span className="pill pill--gold">
            {CATEGORY_LABEL[event.category]} · Year {event.year}
          </span>
          <span className="text-sm text-muted">Dynasty {dynastyName}</span>
        </div>
        <div className="row mb-2">
          {character && (
            <RulerPortrait
              character={character}
              dynasty={dynasty}
              house={house}
              primaryTitle={primaryTitle}
              size="md"
              showCrestBadge
            />
          )}
          <h3 style={{ margin: 0 }}>{event.title}</h3>
        </div>
        <p className="event-desc">{event.description}</p>
        <div className="event-choices">
          {event.choices.map((ch) => (
            <button
              key={ch.id}
              className="event-choice-btn"
              onClick={() => onChoose(ch)}
            >
              <div className="event-choice-title">{ch.label}</div>
              <div className="event-choice-summary">{ch.summary}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
