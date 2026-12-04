import { FenwickTreeIllustration } from '../illustrations/advanced-trees';
import type { VisualizerEntry } from '../types';

/**
 * Wave W7 advanced-b (Advanced): Fenwick tree (fenwick-tree), segment tree (segment-tree), lazy propagation (lazy-propagation).
 * Only this wave edits this file; illustrations go in ../illustrations/advanced-trees.tsx.
 * How to add an entry: ../ADDING_AN_ALGORITHM.md.
 */
export const entries: VisualizerEntry[] = [
  {
    slug: 'fenwick-tree',
    name: 'Fenwick tree',
    nameTh: 'เฟนวิกทรี',
    tags: ['fenwick', 'fenwick tree', 'binary indexed tree', 'bit', 'lowbit', 'prefix sum', 'range sum', 'point update', 'เฟนวิก', 'ผลรวมช่วง', 'ผลรวมสะสม'],
    track: 'advanced',
    order: 210,
    lessonSlug: 'fenwick-tree',
    summaryTh: 'ผลรวมช่วงที่ค่าในอาเรย์เปลี่ยนได้ ทั้งแก้ค่าและถามผลรวมใน O(log N) ด้วยอาเรย์เดียว',
    howItWorksTh:
      'Fenwick tree (BIT) เก็บอาเรย์ t[1..N] ขนาดเท่าเดิม โดย t[i] เก็บผลรวมของช่วง (i - lowbit(i), i] คือช่วงยาว lowbit(i) ที่จบที่ i พอดี '
      + 'lowbit(i) = i & -i คือบิต 1 ที่อยู่ขวาสุดของ i เช่น lowbit(6) = 2 ช่วงที่แต่ละช่องครอบซ้อนกันเป็นชั้น ๆ เหมือนต้นไม้ '
      + 'ถามผลรวม a[1..i] (prefix) ให้เริ่มที่ t[i] แล้วกระโดดลงด้วย i -= i & -i บวก t[i] ไปเรื่อย ๆ จน i เป็น 0 บิต 1 หายไปทีละบิตจึงไม่เกิน log N ครั้ง '
      + 'ผลรวม a[l..r] ก็คือ prefix(r) - prefix(l - 1) '
      + 'แก้ค่า a[p] ให้กระโดดขึ้นด้วย i += i & -i แล้วบวกส่วนที่เปลี่ยนเข้า t[i] ทุกช่องที่ช่วงของมันครอบ p อยู่ จนเกิน N จำง่าย ๆ ว่า ถามลง (-=) แก้ขึ้น (+=)',
    complexity: 'O(log N) ต่อคำสั่ง',
    Illustration: FenwickTreeIllustration,
    load: () => import('../algorithms/advanced-trees/fenwickTree'),
  },
];
