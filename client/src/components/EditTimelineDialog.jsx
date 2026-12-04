import { useEffect, useRef, useState } from 'react';
import { deleteClubEvent, updateClubEvent } from '../api/clubContent.js';
import { useAuth } from '../auth/AuthContext.js';
import { formatEventDate, validateEvent } from '../lib/clubContent.js';
import EventFields from './EventFields.jsx';
import '../styles/components/timeline-dialog.css';
import '../styles/components/content-form.css';

// SH10: the "Edit timeline" pop-up.
// List view: every event (name and date, no description) in a scrolling list,
// each with an Edit button. Edit view: the event's fields with Save, Cancel and
// Delete; Delete asks for confirmation first.
//
// ClubTimeline mounts this only while it's open, so its state resets each time.
// Closing (× button or Esc) fires the dialog's close event, which calls onClose.
export default function EditTimelineDialog({ clubId, events, onSaved, onDeleted, onClose }) {
  const dialogRef = useRef(null);
  const [editingId, setEditingId] = useState(null);
  const [notice, setNotice] = useState('');
  const [lastSavedId, setLastSavedId] = useState(null);

  // showModal() adds the backdrop, keeps keyboard focus inside the pop-up and
  // blocks the page behind it. The guard matters because React StrictMode runs
  // effects twice in development.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const editing = events.find((e) => e.id === editingId) ?? null;

  function backToList(message = '') {
    setEditingId(null);
    setNotice(message);
  }

  // Esc while editing one event goes back to the list instead of closing the pop-up.
  function handleCancel(e) {
    if (editing) {
      e.preventDefault();
      backToList();
    }
  }

  return (
    <dialog
        ref={dialogRef}
        className="timeline-dialog"
        aria-labelledby="edit-timeline-title"
        onCancel={handleCancel}
        onClose={onClose}
    >
        <header className="timeline-dialog-header">
        <h2 id="edit-timeline-title">{editing ? 'Edit event' : 'Edit timeline'}</h2>
        <button
            type="button"
            className="timeline-dialog-close icon-btn"
            aria-label="Close"
            onClick={() => dialogRef.current?.close()}
        >
            ×
        </button>
        </header>

        {editing ? (
        <EditEventForm
            key={editing.id}
            clubId={clubId}
            event={editing}
            onCancel={() => backToList()}
            onSaved={(saved) => {
            onSaved(saved);
            setLastSavedId(saved.id);
            backToList(`Saved “${saved.name}”.`);
            }}
            onDeleted={(event) => {
            onDeleted(event.id);
            backToList(`Deleted “${event.name}”.`);
            }}
        />
        ) : (
        <div className="timeline-dialog-body">
            {notice && (
            <p className="status" role="status">
                {notice}
            </p>
            )}
            {events.length === 0 ? (
            <p className="status">There are no events left on the timeline.</p>
            ) : (
            <ul className="timeline-dialog-list">
                {events.map((event) => (
                <li key={event.id} className={event.id === lastSavedId ? 'just-saved' : undefined}>
                    <div className="timeline-dialog-item">
                    <span className="timeline-dialog-name" title={event.name}>{event.name}</span>
                    <time dateTime={event.date}> {formatEventDate(event.date)} </time>
                    </div>
                    <button
                    className="link-btn"
                    type="button"
                    onClick={() => setEditingId(event.id)}
                    aria-label={`Edit ${event.name}`}
                    >
                    Edit
                    </button>
                </li>
                ))}
            </ul>
            )}
        </div>
        )}
    </dialog>
  );
}

function EditEventForm({ clubId, event, onSaved, onDeleted, onCancel }) {
  const { token } = useAuth();
  const [form, setForm] = useState({
    name: event.name,
    date: event.date,
    description: event.description ?? '',
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  }

  // Compared the way the server stores them (trimmed), so adding a trailing
  // space doesn't count as a change.
  const unchanged =
    form.name.trim() === event.name &&
    form.date === event.date &&
    form.description.trim() === (event.description ?? '');

  async function handleSave(e) {
    e.preventDefault();
    if (confirmingDelete) return; // Enter in a field while the delete prompt is open
    setFormError('');
    const fieldErrors = validateEvent(form);
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length) return;
    if (unchanged) return onCancel();

    setBusy(true);
    try {
      onSaved(await updateClubEvent(clubId, event.id, form, token));
      // No setBusy(false): onSaved returns to the list and this form unmounts.
    } catch (err) {
      if (err.fields) setErrors(err.fields);
      else if (err.status === 404) {
        setFormError('This event no longer exists. Reload the page to see the latest timeline.');
      } else setFormError(err.message);
      setBusy(false);
    }
  }

  async function handleDelete() {
    setFormError('');
    setBusy(true);
    try {
      await deleteClubEvent(clubId, event.id, token);
      onDeleted(event);
    } catch (err) {
      // 404: it was already deleted (e.g. in another tab), so the goal is reached.
      if (err.status === 404) return onDeleted(event);
      setFormError(err.message);
      setConfirmingDelete(false);
      setBusy(false);
    }
  }

  return (
    <form className="content-form timeline-dialog-body" onSubmit={handleSave} noValidate>
      <EventFields form={form} errors={errors} onChange={update} />
      {formError && (
        <p className="error" role="alert">
          {formError}
        </p>
      )}

      {confirmingDelete ? (
        <div className="delete-confirm" role="group" aria-label="Confirm delete">
          <p>Delete “{event.name}” from the timeline? This can’t be undone.</p>
          <div className="dialog-actions">
            <button type="button" className="btn btn--secondary" onClick={() => setConfirmingDelete(false)} disabled={busy}>
              Keep event
            </button>
            <button type="button" className="btn btn--danger" onClick={handleDelete} disabled={busy}>
              {busy ? 'Deleting…' : 'Delete event'}
            </button>
          </div>
        </div>
      ) : (
        <div className="dialog-actions">
          <button
            type="button"
            className="btn btn--danger-outline"
            onClick={() => setConfirmingDelete(true)}
            disabled={busy}
          >
            Delete
          </button>
          <span className="dialog-actions-spacer" />
          <button type="button" className="btn btn--secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      )}
    </form>
  );
}