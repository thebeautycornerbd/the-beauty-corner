import { Link } from 'react-router-dom';
import styles from './CollectionBanners.module.css';

const banners = [
  {
    title: 'NEW ARRIVALS',
    subtitle: 'Discover the latest collection',
    href: '/new-arrivals',
    image: 'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1800&q=85',
    tone: 'new',
  },
  {
    title: 'BEST SELLERS',
    subtitle: 'The pieces everyone loves',
    href: '/best-sellers',
    image: 'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1800&q=85',
    tone: 'best',
  },
  {
    title: 'FEATURED',
    subtitle: 'A curated edit, chosen for you',
    href: '/shop',
    image: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=1800&q=85',
    tone: 'featured',
  },
];

export default function CollectionBanners() {
  return (
    <section className={styles.section} aria-label="Featured collections">
      <div className={styles.container}>
        {banners.map((banner, index) => (
          <Link
            key={banner.title}
            to={banner.href}
            className={`${styles.banner} ${styles[banner.tone]}`}
            style={{ '--banner-image': `url("${banner.image}")` }}
          >
            <span className={styles.number}>0{index + 1} / COLLECTION</span>
            <span className={styles.copy}>
              <span className={styles.title}>{banner.title}</span>
              <span className={styles.subtitle}>{banner.subtitle}</span>
              <span className={styles.cta}>EXPLORE NOW <span aria-hidden="true">↗</span></span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
