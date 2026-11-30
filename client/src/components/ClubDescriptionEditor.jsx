
import { useState } from 'react';

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

export default function ClubDescriptionEditor({
    initialDescription = '',
    initialImages = [],
    onSaveDraft,
    onPublish,
    onRemoveSavedImage,
}) {
  const [description, setDescription] = useState(initialDescription);
  const [images, setImages] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  function handleImageChange(event) {
    setError('');

    const files = Array.from(event.target.files);

    for (const file of files) {
      if (!['image/jpeg', 'image/png'].includes(file.type)) {
        setError('Only JPG and PNG images are allowed.');
        event.target.value = '';
        return;
      }

      if (file.size > MAX_IMAGE_SIZE) {
        setError('Each image must be 5 MB or smaller.');
        event.target.value = '';
        return;
      }
    }

    setImages((previous) => [...previous, ...files]);
    event.target.value = '';
  }

  function removeImage(index) {
    setImages((previous) =>
      previous.filter((_, i) => i !== index)
    );
  }

  async function handleSave() {
    setError('');
    setMessage('');
    setLoading(true);

    try {
      await onSaveDraft({ description, images });
      setMessage('Draft saved successfully.');
    } catch (err) {
      setError(err.message || 'Could not save draft.');
    } finally {
      setLoading(false);
    }
  }

  async function handlePublish() {
    setError('');
    setMessage('');
    setLoading(true);

    try {
      await onPublish();
      setMessage('Description published successfully.');
    } catch (err) {
      setError(err.message || 'Could not publish.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section>
      <h2>Club Description Editor</h2>

      <label htmlFor="club-description">Description</label>

      <textarea
        id="club-description"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        rows={8}
        placeholder="Tell students about your club..."
      />

      <h3>Images</h3>
	
	{initialImages.length > 0 && (
    	  <div>
            <h4>Saved Draft Images</h4>
            <ul>
              {initialImages.map((path) => (
                <li key={path}>
                    <span>{path.split('/').pop()}</span>
                    <button
                        type="button"
                        disabled={loading}
                        onClick={() => onRemoveSavedImage(path)}
                    >
                        Remove
                    </button>
                </li>
              ))}
            </ul>
          </div>
	)}


      <input
        type="file"
        accept=".jpg,.jpeg,.png"
        multiple
        onChange={handleImageChange}
      />

      <p>Accepted formats: JPG, PNG. Maximum size: 5 MB per image.</p>

      <ul>
        {images.map((file, index) => (
          <li key={`${file.name}-${index}`}>
            {file.name}
            <button
              type="button"
              onClick={() => removeImage(index)}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>

      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}

      <button
        type="button"
        onClick={handleSave}
        disabled={loading}
      >
        Save Draft
      </button>

      <button
        type="button"
        onClick={handlePublish}
        disabled={loading}
      >
        Publish Saved Draft
      </button>
    </section>
  );
}
