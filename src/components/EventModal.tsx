import type { ActiveEventCard, EventChoice } from '../game/types';

interface EventModalProps {
  event: ActiveEventCard;
  dynastyName: string;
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

export function EventModal({ event, dynastyName, onChoose }: EventModalProps) {
  return (
    <div className="modal-backdrop" style={{ zIndex: 120 }}>
      <div className="event-modal">
        <div className="event-header">
          <span className="chronicle-badge" style={{ borderColor: '#f2cf72', color: '#f2cf72', width: 'auto', padding: '2px 8px' }}>
            {CATEGORY_LABEL[event.category]} · Year {event.year}
          </span>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Dynasty {dynastyName}</span>
        </div>
        <h3>{event.title}</h3>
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
