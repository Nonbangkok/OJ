import { BinarySearchIllustration } from './illustrations';
import type { VisualizerEntry } from './types';

export const VISUALIZER_PATH = '/visualizer';
export const visualizerPath = (slug: string): string => `${VISUALIZER_PATH}/${encodeURIComponent(slug)}`;

/** Every visualization, in catalog order. Algorithm code loads only when its viewer opens. */
export const VISUALIZERS: VisualizerEntry[] = [
  {
    slug: 'binary-search',
    name: 'Binary search',
    nameTh: 'ไบนารีเสิร์ช',
    tags: ['binary search', 'ไบนารี', 'ตัดครึ่ง', 'lower_bound', 'upper_bound', 'firstAtLeast', 'firstGreater'],
    track: 'foundations',
    lessonSlug: 'binary-search-array',
    summaryTh: 'หาตำแหน่งในอาเรย์ที่เรียงแล้ว โดยตัดช่วงที่ยังไม่รู้ทิ้งทีละครึ่ง',
    howItWorksTh:
      'มองอาเรย์ที่เรียงแล้วเป็นแถบสองสี ตัวที่ a[i] < x เป็นสีแดงอยู่ซ้ายทั้งหมด ตัวที่ a[i] >= x เป็นสีเขียวอยู่ขวาทั้งหมด '
      + 'เราแค่ต้องหาจุดเปลี่ยนสี ใช้ช่วง half-open [lo, hi) แทนส่วนที่ยังไม่รู้ เริ่มที่ lo = 0, hi = n (ยังไม่รู้อะไรเลย) '
      + 'แล้วดูตัวกลาง mid ถ้า a[mid] < x แปลว่า mid เป็นสีแดง ให้ lo = mid + 1 ไม่อย่างนั้นให้ hi = mid '
      + 'ช่วงแคบลงครึ่งหนึ่งทุกรอบ พอ lo == hi ช่วงที่ไม่รู้ก็ว่าง lo คือดัชนีแรกที่ a[i] >= x พอดี (เหมือน std::lower_bound) '
      + 'ถ้าเปลี่ยน < เป็น <= ก็ได้ดัชนีแรกที่ a[i] > x (เหมือน std::upper_bound)',
    complexity: 'O(log n)',
    Illustration: BinarySearchIllustration,
    load: () => import('./algorithms/binarySearch'),
  },
];

export function findVisualizer(slug: string): VisualizerEntry | undefined {
  return VISUALIZERS.find((entry) => entry.slug === slug);
}

/** Case-insensitive substring match over name, Thai name, tags and slug; an empty query keeps everything. */
export function searchVisualizers(query: string): VisualizerEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return VISUALIZERS;
  return VISUALIZERS.filter((entry) =>
    [entry.name, entry.nameTh, entry.slug, ...entry.tags].some((field) => field.toLowerCase().includes(q)));
}
