import { Link, useSearchParams } from 'react-router-dom';
import { Input, PageHeader } from '../../components/ui';
import { searchVisualizers, visualizerPath } from '../../features/visualizer/registry';
import { TRACK_LABELS, TRACK_ORDER } from '../../features/visualizer/types';
import styles from './Visualizer.module.css';

/** /visualizer — the catalog, grouped by Learn track, filtered by ?q=. */
export default function VisualizerHome() {
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const results = searchVisualizers(query);
  const sections = TRACK_ORDER
    .map((track) => ({ track, entries: results.filter((entry) => entry.track === track) }))
    .filter((section) => section.entries.length > 0);

  const setQuery = (value: string) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set('q', value);
      else next.delete('q');
      return next;
    }, { replace: true });
  };

  return (
    <div className={styles.page} data-full-width="">
      <PageHeader
        title="Visualizer"
        description="Watch algorithms run step by step."
        actions={(
          <Input
            type="search"
            className={styles.search}
            aria-label="Search visualizations"
            placeholder="Search… heap, ไบนารี"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        )}
      />
      {sections.length === 0 && <p className={styles.empty}>No visualizations match</p>}
      {sections.map(({ track, entries }) => (
        <section key={track} className={styles.section} aria-labelledby={`viz-track-${track}`}>
          <h2 id={`viz-track-${track}`} className={styles.sectionTitle}>{TRACK_LABELS[track]}</h2>
          <ul className={styles.grid}>
            {entries.map(({ slug, name, summaryTh, Illustration }) => (
              <li key={slug}>
                <Link to={visualizerPath(slug)} className={styles.card}>
                  <span className={styles.art}><Illustration /></span>
                  <span className={styles.cardName}>{name}</span>
                  <span className={styles.cardSummary}>{summaryTh}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
