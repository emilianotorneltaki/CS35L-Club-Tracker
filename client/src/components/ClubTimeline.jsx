import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth/AuthContext.js';
import {
  formatEventDate,
  sortEvents,
  validateEvent,
} from '../lib/clubContent.js';
import EventFields from './EventFields.jsx';
import EditTimelineDialog from './EditTimelineDialog.jsx';
import '../styles/components/timeline.css';
import '../styles/components/content-form.css';

const EMPTY_EVENT = { name: '', date: '', description: '' };

// The club's events in date order, joined by a line. The club's own account
// also gets a form to add events. The event matching `highlightId` (from a
// SH5 deadline notification) is highlighted and scrolled into view.
export default function ClubTimeline({ clubId, events, onEventsChange, canEdit, highlightId }) {
  const highlightRef = useRef(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const hasHighlight = Boolean(highlightId) && events.some((e) => e.id === highlightId);

  useEffect(() => {
    if (hasHighlight) highlightRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [hasHighlight, highlightId]);

  return (
    <section className="timeline-section" aria-label="Club timeline">
      {canEdit && (
        <AddEventForm
          clubId={clubId}
          onAdded={(event) => onEventsChange((prev) => sortEvents([...prev, event]))}
        />
      )}
      {canEdit && events.length > 0 && (
        <div className='timeline-toolbar'>
          <button type='button' className='btn btn--secondary' onClick={() => setEditorOpen(true)}>
            Edit timeline
          </button>
        </div>
      )}
      {canEdit && editorOpen && (
        <EditTimelineDialog 
          clubId={clubId} 
          events={events} 
          onSaved={(saved) => 
            onEventsChange((prev) => sortEvents(prev.map((e) => (e.id === saved.id ? saved : e))))} 
          onDeleted={(id) => onEventsChange((prev) => prev.filter((e) => e.id !== id))}
          onClose={() => setEditorOpen(false)}
        />
      )}
      {events.length === 0 ? (
        <p className="status">No events on the timeline yet.</p>
      ) : (
        <ol className="timeline">
          {events.map((event) => (
            <li
              key={event.id}
              ref={event.id === highlightId ? highlightRef : undefined}
              className={`timeline-item${event.id === highlightId ? ' highlighted' : ''}`}
              aria-current={event.id === highlightId ? 'true' : undefined}
            >
              <span className="timeline-dot" aria-hidden="true" />
              <time className="timeline-date" dateTime={event.date}>
                {formatEventDate(event.date)}
              </time>
              <h3 className="timeline-name">{event.name}</h3>
              {event.description && <p className="timeline-description">{event.description}</p>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function AddEventForm({ clubId, onAdded }) {
  const { token } = useAuth();
  const [form, setForm] = useState(EMPTY_EVENT);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);


  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError('');
    const fieldErrors = validateEvent(form);
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length) return;

    setSaving(true);
    try {
      const event = await api(`/clubs/${clubId}/events`, { method: 'POST', body: form, token });
      onAdded(event);
      setForm(EMPTY_EVENT);
    } catch (err) {
      if (err.fields) setErrors(err.fields);
      else setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="content-form" onSubmit={handleSubmit} noValidate>
      <h2>Add an event</h2>
      <EventFields form={form} errors={errors} onChange={update} />
      {formError && <p className="error" role="alert">{formError}</p>}
      <button type="submit" className="btn btn--primary" disabled={saving}>
        {saving ? 'Adding…' : 'Add event'}
      </button>
    </form>
  );
}
