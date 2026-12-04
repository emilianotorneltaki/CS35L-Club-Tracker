import { useEffect, useState } from 'react';
import '../styles/components/description-editor.css';
import '../styles/components/file-input.css';

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const MAX_IMAGES = 10;
const MAX_DESCRIPTION_LENGTH = 2000;

function LocalImagePreview({ file }) {
  const [url, setUrl] = useState('');

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);

    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  return url ? (
    <img
      src={url}
      alt={file.name}
      style={{ maxWidth: '200px' }}
    />
  ) : null;
}

export default function ClubDescriptionEditor({
  initialDescription = '',
  initialImages = [],
  draftPreviews = [],
  onSaveDraft,
  onPublish,
  onRemoveSavedImage,
}) {
  const [description, setDescription] =
    useState(initialDescription);

  const [images, setImages] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  function handleImageChange(event) {
    setError('');
    setMessage('');

    const files = Array.from(event.target.files);
    event.target.value = '';

    if (
      initialImages.length + images.length + files.length
      > MAX_IMAGES
    ) {
      setError('A maximum of 10 images is allowed.');
      return;
    }

    for (const file of files) {
      const validExtension = /\.(jpe?g|png)$/i.test(file.name);
      const validMimeType = ['image/jpeg', 'image/png'].includes(file.type);

      if (!validExtension && !validMimeType) {
        setError('Only JPG and PNG images are allowed.');
        return;
      }

      if (file.size > MAX_IMAGE_SIZE) {
        setError('Each image must be 5 MB or smaller.');
        return;
      }
    }

    setImages((previous) => [...previous, ...files]);
  }

  function removeImage(index) {
    setImages((previous) =>
      previous.filter((_, i) => i !== index)
    );
  }

  async function handleRemoveSaved(path) {
    setError('');
    setMessage('');
    setLoading(true);

    try {
      await onRemoveSavedImage(path);
      setMessage('Draft image removed.');
    } catch (err) {
      setError(err.message || 'Could not remove image.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    setError('');
    setMessage('');

    if (description.length > MAX_DESCRIPTION_LENGTH) {
      setError(`Description must be ${MAX_DESCRIPTION_LENGTH} characters or fewer.`);
      return;
    }

    setLoading(true);

    try {
      await onSaveDraft({ description, images });
      setImages([]);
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

  const hasUnsavedChanges =
    description !== initialDescription ||
    images.length > 0;

  return (
    <section>
      <h2>Club Description Editor</h2>

        <label htmlFor="club-description">
        Description (maximum {MAX_DESCRIPTION_LENGTH} characters)
      </label>

      <textarea
        className="textarea"
        id="club-description"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        maxLength={MAX_DESCRIPTION_LENGTH}
        aria-describedby="description-character-count"
        rows={8}
        disabled={loading}
        placeholder="Tell students about your club..."
      />

      <p
        id="description-character-count"
        className="description-character-count"
      >
        {description.length}/{MAX_DESCRIPTION_LENGTH} characters
      </p>

      <h3>Images</h3>

      {initialImages.length > 0 && (
        <div>
          <h4>Saved Draft Images</h4>

          <ul>
            {initialImages.map((path) => {
              const preview = draftPreviews.find(
                (image) => image.path === path
              );

              return (
                <li key={path}>
                  {preview?.url ? (
                    <img
                      src={preview.url}
                      alt="Saved draft image"
                      style={{ maxWidth: '200px' }}
                    />
                  ) : (
                    <span>{path.split('/').pop()}</span>
                  )}

                  <button
                    className="link-btn link-btn--danger"
                    type="button"
                    disabled={loading}
                    onClick={() => handleRemoveSaved(path)}
                  >
                    Remove
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <input
        type="file"
        accept=".jpg,.jpeg,.png"
        multiple
        disabled={loading}
        onChange={handleImageChange}
      />

      <p>
        Accepted formats: JPG, PNG.
        Maximum size: 5 MB per image.
        Maximum 10 images.
      </p>

      {images.length > 0 && (
        <div>
          <h4>New Images</h4>

          <ul>
            {images.map((file, index) => (
              <li key={`${file.name}-${index}`}>
                <LocalImagePreview file={file} />

                <p>{file.name}</p>

                <button
                  className="link-btn link-btn--danger"
                  type="button"
                  disabled={loading}
                  onClick={() => removeImage(index)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}

      {hasUnsavedChanges && (
        <p>Save your changes before publishing.</p>
      )}

      <button
        className="btn btn--secondary"
        type="button"
        onClick={handleSave}
        disabled={loading}
      >
        Save Draft
      </button>

      <button
        className="btn btn--primary"
        type="button"
        onClick={handlePublish}
        disabled={
          loading ||
          hasUnsavedChanges ||
          description.length > MAX_DESCRIPTION_LENGTH
        }
      >
        Publish Saved Draft
      </button>
    </section>
  );
}
