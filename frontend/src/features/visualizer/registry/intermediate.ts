import { GreedyIllustration } from '../illustrations/intermediate';
import type { VisualizerEntry } from '../types';

/**
 * Wave W4 intermediate-a (Intermediate): greedy (greedy), merge sort (divide-and-conquer), backtracking / BFS over states (state-space-search), 1D DP (dp-basics).
 * Only this wave edits this file; illustrations go in ../illustrations/intermediate.tsx.
 * How to add an entry: ../ADDING_AN_ALGORITHM.md.
 */
export const entries: VisualizerEntry[] = [
  {
    slug: 'greedy',
    name: 'Greedy: activity selection',
    nameTh: 'กรีดี: เลือกกิจกรรม',
    tags: ['greedy', 'กรีดี', 'ละโมบ', 'activity selection', 'เลือกกิจกรรม', 'interval scheduling', 'sort by end', 'exchange argument', 'intervals'],
    track: 'intermediate',
    order: 110,
    lessonSlug: 'greedy',
    summaryTh: 'เลือกกิจกรรมที่ไม่ทับกันให้ได้มากที่สุด โดยเรียงตามเวลาจบแล้วหยิบอันที่ไม่ทับกับอันล่าสุด',
    howItWorksTh:
      'ถ้าลองเลือกอันที่เริ่มเร็วสุดหรือสั้นสุดก่อน จะเจอกรณีที่พังได้ แต่ถ้าเลือกอันที่ **จบเร็วสุด** ก่อน จะไม่เคยเสียหาย '
      + 'เพราะสลับ o1 ในคำตอบที่ดีที่สุดเป็นอันที่จบเร็วสุดได้เสมอ (exchange argument) ดังนั้นโค้ดแค่ sort ตามเวลาจบ (เก็บเป็นคู่ (end, start)) '
      + 'แล้วไล่จากซ้ายไปขวา เก็บ lastEnd = เวลาจบของอันล่าสุดที่เลือก ถ้า s >= lastEnd แปลว่าไม่ทับ ก็เลือกเลย (taken++, lastEnd = e) '
      + 'ถ้าไม่ใช่ก็ข้าม ไม่ย้อนกลับมาแก้ ในภาพ แท่งเขียวคืออันที่เลือก แท่งเส้นประขีดฆ่าคืออันที่ทับ เส้นประสีส้มคือ lastEnd',
    complexity: 'O(n log n)',
    Illustration: GreedyIllustration,
    load: () => import('../algorithms/intermediate/activitySelection'),
  },
];
