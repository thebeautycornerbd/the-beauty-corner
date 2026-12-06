import { Link } from 'react-router-dom';
import ImagePlaceholder from '../ui/ImagePlaceholder.jsx';
import { DEPARTMENTS } from '../../config/defaults.js';
import styles from './CollectionGrid.module.css';

// Names and photos come from the database when available.
const normalizeName = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
export default function CollectionGrid({ categories = [], title = 'Shop by collection', showMen = true, showKids = false }) {
  const visibleDepartments = DEPARTMENTS.filter((department) => {
    if (department.slug === 'men' && !showMen) return false;
    if (department.slug === 'kids' && !showKids) return false;
    return true;
  });
  const tiles = visibleDepartments.map((fallback) => {
    const live = categories.find((c) => c.slug === fallback.slug || normalizeName(c.name) === normalizeName(fallback.name));
    return { slug: fallback.slug, name: live?.name ?? fallback.name, imageUrl: live?.imageUrl || live?.children?.find((child) => child.imageUrl)?.imageUrl || '' };
  });

  return (
    <section className="section" aria-labelledby="collections-title">
      <div className={`container ${styles.container}`}>
        <h2 id="collections-title" className={styles.title}>
          {title || 'Shop by collection'}
        </h2>
        <ul className={styles.grid}>
          {tiles.map((tile, index) => (
            <li key={tile.slug} className={`${styles.tile} ${index < 2 ? styles.large : ''}`}>
              <Link to={`/${tile.slug}`} className={styles.link}>
                <span className={styles.media}>
                  {tile.imageUrl ? (
                    <img src={tile.imageUrl} alt={`${tile.name} collection`} loading="lazy" decoding="async" className={styles.image} onError={(event) => { event.currentTarget.hidden = true; }} />
                  ) : (
                    <ImagePlaceholder label={`${tile.name} collection, image coming soon`} />
                  )}
                </span>
                <span className={styles.name}>{tile.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
