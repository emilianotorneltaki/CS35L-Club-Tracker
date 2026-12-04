
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ClubDescriptionEditor from '../components/ClubDescriptionEditor';
import {
  getClubDescription,
  saveClubDraft,
  publishClubDescription,
  uploadClubImages,
  getDraftImagePreviews,
} from '../services/clubDescription';
import '../styles/components/club-page.css';
import '../styles/components/description-editor.css';

export default function ClubDescriptionPage({ accessToken }) {
  const [club, setClub] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [draftPreviews, setDraftPreviews] = useState([]);
  const [previewError, setPreviewError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadClub() {
      if (!accessToken) {
        setError('Please log in to your club account.');
        setLoading(false);
        return;
      }

      try {
        const data = await getClubDescription(accessToken);
        if (active) setClub(data);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadClub();

    return () => {
      active = false;
    };
  }, [accessToken]);

const draftImages = club?.draft_images;

useEffect(() => {
  if (!accessToken || !draftImages) return;

  let active = true;

  setPreviewError('');
  setDraftPreviews([]);

  getDraftImagePreviews(accessToken)
    .then((result) => {
      if (active) setDraftPreviews(result.images);
    })
    .catch((err) => {
      if (active) setPreviewError(err.message);
    });

  return () => {
    active = false;
  };
}, [accessToken, draftImages]);

  async function handleSaveDraft({ description, images }) {
    const existingImages = club.draft_images || [];

    let newImagePaths = [];

    if (images.length > 0) {
      newImagePaths = await uploadClubImages(accessToken, images);
    }

    const allImages = [...existingImages, ...newImagePaths];

    const result = await saveClubDraft(
      accessToken,
      description,
      allImages
    );

    setClub((previous) => ({
      ...previous,
      draft_description: result.club.draft_description,
      draft_images: result.club.draft_images,
    }));
  }

  
  async function handleRemoveSavedImage(path) {
    const updatedImages = (club.draft_images || []).filter(
        (image) => image !== path
    );

    const result = await saveClubDraft(
        accessToken,
        club.draft_description,
        updatedImages
    );

    setClub((previous) => ({
        ...previous,
        draft_images: result.club.draft_images,
    }));
  }


  async function handlePublish() {
    const result = await publishClubDescription(accessToken);

    setClub((previous) => ({
      ...previous,
      published_description: result.club.published_description,
      published_images: result.club.published_images,
    }));
  }

  if (loading) return <p>Loading club description...</p>;
  if (error) return <p role="alert">{error}</p>;

  return (
    <main className="page description-editor-page">
      <Link to="/dashboard" className="back-link">
        ← Back to dashboard
      </Link>
      <h1 className="page-title">{club.name}</h1>
	{previewError && <p role="alert">{previewError}</p>}

      <ClubDescriptionEditor
    	key={club.id}
    	initialDescription={club.draft_description}
    	initialImages={club.draft_images || []}
        draftPreviews={draftPreviews}
	onSaveDraft={handleSaveDraft}
    	onPublish={handlePublish}
    	onRemoveSavedImage={handleRemoveSavedImage}
	/>

      <section className="published-description-panel club-description">
        <h2>Currently Published Description</h2>

        <p>
          {club.published_description || 'No description published yet.'}
        </p>

        <div className="club-images">
          {(club.published_images || []).map((url) => (
            <img
              key={url}
              src={url}
              alt="Published club image"
              style={{ maxWidth: '250px' }}
            />
          ))}
        </div>
      </section>
    </main>
  );
}
	
