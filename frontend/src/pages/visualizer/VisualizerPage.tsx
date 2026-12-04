import { useParams } from 'react-router-dom';
import { Viewer } from '../../features/visualizer/Viewer';
import { findVisualizer } from '../../features/visualizer/registry';
import NotFound from '../notfound/NotFound';

/** /visualizer/:algoSlug — one algorithm's step-by-step viewer. */
export default function VisualizerPage() {
  const { algoSlug } = useParams();
  const entry = algoSlug ? findVisualizer(algoSlug) : undefined;
  if (!entry) return <NotFound />;
  // Keyed by slug: moving to another algorithm resets input, options, steps and index.
  return <Viewer key={entry.slug} entry={entry} />;
}
