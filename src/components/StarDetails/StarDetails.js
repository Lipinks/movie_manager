import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import EmptyState from '../common/EmptyState';
import EditStarDialog from './EditStarDialog/EditStarDialog';
import afterStarEdit from './EditStarDialog/afterStarEdit';
import StarLinks from './StarLinks/StarLinks';
import VideosPage from '../VideosPage/VideosPage';
import * as starsService from '../../services/starsService';
import { isSameStar, toStarKey } from '../../utils/starName';

/**
 * A single star's page. Video listing, adding and editing all live in
 * VideosPage — this component only resolves the star from the route and owns
 * the "edit star" dialog.
 */
const StarDetails = ({ starName, stars = [], onStarsUpdate }) => {
  const [showEditStar, setShowEditStar] = useState(false);

  const starIndex = stars.findIndex((s) => isSameStar(s.Name, starName));
  const star = starIndex !== -1 ? stars[starIndex] : null;
  const starTags = useMemo(() => starsService.getTags(star), [star]);

  const saveStar = (updatedStar) => {
    const updatedStars = [...stars];
    updatedStars[starIndex] = updatedStar;
    // App owns persistence — writing here as well used to double-save.
    onStarsUpdate(updatedStars);
  };

  const handleEditSave = (updatedStar) => {
    saveStar(updatedStar);
    // This comes last: if the star can't be saved, the videos keep their tags.
    afterStarEdit(star, updatedStar);
    setShowEditStar(false);
  };

  if (!star) {
    return (
      <main className="page">
        <EmptyState icon="star" title="Actor not found" hint="They may have been deleted.">
          <Link className="btn" to="/">Back to all actors</Link>
        </EmptyState>
      </main>
    );
  }

  return (
    <>
      <VideosPage
        starName={star.Name}
        starImage={star.Image_Link}
        starDataBase={star.Data_Base}
        starTags={starTags}
        onEditStar={() => setShowEditStar(true)}
        // The key clears a half-typed address when another star is opened.
        sidebarExtra={<StarLinks key={star.Name} star={star} onChange={saveStar} />}
      />

      {showEditStar && (
        <EditStarDialog star={star} onSave={handleEditSave} onCancel={() => setShowEditStar(false)} />
      )}
    </>
  );
};

/**
 * The page of the star in the address. Each star gets a page of its own, so
 * that nothing half done for one of them (an open pop-up, a typed address)
 * carries over when another star is opened.
 */
const StarPage = (props) => {
  const { starName } = useParams();
  return <StarDetails key={toStarKey(starName)} starName={starName} {...props} />;
};

export default StarPage;
