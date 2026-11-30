
import { useEffect, useState } from 'react';
import ClubDescriptionEditor from '../components/ClubDescriptionEditor';
import {
  getClubDescription,
  saveClubDraft,
  publishClubDescription,
  uploadClubImages,
} from '../services/clubDescription';

export default function ClubDescriptionPage({ accessToken }) {
  const [club, setClub] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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
    <main>
      <h1>{club.name}</h1>

      <ClubDescriptionEditor
    	key={club.id}
    	initialDescription={club.draft_description}
    	initialImages={club.draft_images || []}
    	onSaveDraft={handleSaveDraft}
    	onPublish={handlePublish}
    	onRemoveSavedImage={handleRemoveSavedImage}
	/>

      <section>
        <h2>Currently Published Description</h2>
        <p>{club.published_description || 'No description published yet.'}</p>
      </section>
    </main>
  );
}
	
