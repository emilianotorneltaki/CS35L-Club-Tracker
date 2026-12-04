import { EVENT_DESCRIPTION_MAX, EVENT_NAME_MAX } from '../lib/clubContent.js';
import '../styles/components/content-form.css';

// The name, date and description inputs shared by the "Add an event" form (SH9)
// and the edit form inside the Edit timeline dialog (SH10).
// `form` is { name, date, description }; `onChange(field, value)` updates one field.
export default function EventFields({ form, errors, onChange }) {
  const descriptionLength = form.description.trim().length;
  const nameLength = form.name.trim().length;

  return (
    <>
      <div className="form-row">
        <label>
          Event name
          <input
            className="input"
            value={form.name}
            onChange={(e) => onChange('name', e.target.value)}
            aria-invalid={Boolean(errors.name)}
          />
          <span className={`char-count${nameLength > EVENT_NAME_MAX ? ' over' : ''}`}>
            {nameLength}/{EVENT_NAME_MAX}
          </span>
          {errors.name && <span className="field-error" role="alert">{errors.name}</span>}
        </label>
        <label>
          Date
          <input
            className="input"
            type="date"
            value={form.date}
            onChange={(e) => onChange('date', e.target.value)}
            aria-invalid={Boolean(errors.date)}
          />
          {errors.date && <span className="field-error" role="alert">{errors.date}</span>}
        </label>
      </div>
      <label>
        Description
        <textarea
          className="textarea"
          rows={3}
          value={form.description}
          onChange={(e) => onChange('description', e.target.value)}
          aria-invalid={Boolean(errors.description)}
        />
        <span className={`char-count${descriptionLength > EVENT_DESCRIPTION_MAX ? ' over' : ''}`}>
          {descriptionLength}/{EVENT_DESCRIPTION_MAX}
        </span>
        {errors.description && (
          <span className="field-error" role="alert">{errors.description}</span>
        )}
      </label>
    </>
  );
}