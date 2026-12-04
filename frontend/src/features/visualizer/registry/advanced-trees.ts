import { FenwickTreeIllustration, LazyPropagationIllustration, SegmentTreeIllustration } from '../illustrations/advanced-trees';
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
  {
    slug: 'segment-tree',
    name: 'Segment tree',
    nameTh: 'เซกเมนต์ทรี',
    tags: ['segment tree', 'segtree', 'range query', 'range sum', 'point update', 'merge', 'identity', 'divide and conquer', 'เซกเมนต์', 'ต้นไม้ช่วง', 'ผลรวมช่วง', 'แก้ค่าจุดเดียว'],
    track: 'advanced',
    order: 310,
    lessonSlug: 'segment-tree',
    summaryTh: 'ต้นไม้ที่เก็บคำตอบของทุกช่วงที่ได้จากการแบ่งครึ่ง แก้ค่าจุดเดียวและถามช่วงได้ใน O(log N)',
    howItWorksTh:
      'แบ่งครึ่งไปเรื่อย ๆ: โหนดบนสุด (ราก = 1) ดูแลทั้งช่วง [1, N] ลูกซ้าย (2v) ดูแลครึ่งซ้าย ลูกขวา (2v + 1) ดูแลครึ่งขวา จนเหลือช่วงยาว 1 ซึ่งเป็นใบ '
      + 'ทุกโหนดเก็บคำตอบของช่วงตัวเองไว้ เช่น ผลรวม ช่วงของแต่ละโหนดไม่ต้องเก็บเพราะคำนวณจาก tl, tr, tm ตอนเดินลงได้ '
      + 'build สร้างลูกทั้งสองก่อนแล้ว merge เป็นค่าของตัวเอง update เดินจากรากลงไปหาใบของ pos ทางเดียว แก้ใบ แล้วคิดค่าของทุกโหนดบนทางกลับขึ้นมาใหม่ '
      + 'query ที่แต่ละโหนดมีสามกรณี: ช่วงไม่ทับ [l, r] เลย คืน identity (0 สำหรับผลรวม), ช่วงอยู่ข้างในทั้งก้อน คืนค่าที่เก็บไว้เลยไม่ต้องลงต่อ, ทับบางส่วน ถามลูกทั้งสองแล้ว merge '
      + 'แต่ละชั้นแตกต่อได้ไม่เกินสองโหนด จึงเป็น O(log N)',
    complexity: 'O(log N) ต่อคำสั่ง',
    Illustration: SegmentTreeIllustration,
    load: () => import('../algorithms/advanced-trees/segmentTree'),
  },
];
