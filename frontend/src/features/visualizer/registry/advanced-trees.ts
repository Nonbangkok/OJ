import {
  FenwickMedianIllustration,
  FenwickRangeAddIllustration,
  FenwickTreeIllustration,
  LazyPropagationIllustration,
  SegmentTreeBottomUpIllustration,
  SegmentTreeIllustration,
} from '../illustrations/advanced-trees';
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
  {
    slug: 'lazy-propagation',
    name: 'Lazy propagation',
    nameTh: 'ลาซีโพรพาเกชัน',
    tags: ['lazy propagation', 'lazy', 'lazy tag', 'push', 'push down', 'range update', 'range add', 'segment tree', 'applyAdd', 'ป้ายค้าง', 'แก้ทั้งช่วง', 'บวกทั้งช่วง', 'เซกเมนต์ทรี'],
    track: 'advanced',
    order: 320,
    lessonSlug: 'lazy-propagation',
    summaryTh: 'บวกทั้งช่วงพร้อมถามค่าน้อยสุดของช่วงใน O(log N) ด้วยป้ายค้าง (lazy tag) บน segment tree',
    howItWorksTh:
      'ถ้าเรียก update จุดเดียวซ้ำทั้งช่วงจะช้า lazy propagation จึงเลื่อนงานไว้ก่อน: แต่ละโหนดมีค่าของตัวเอง (ถูกต้องเสมอ) กับป้ายค้าง lz[v] คืองานที่รับมาแล้วแต่ยังไม่ส่งต่อให้ลูก '
      + 'applyAdd(v, x) แก้ค่าของโหนดทันที (ค่าน้อยสุดของช่วงก็บวก x ไปด้วย) แล้วบวก x เข้าป้าย ส่วน push(v) ส่งป้ายของ v ลงไปให้ลูกทั้งสองด้วย applyAdd แล้วล้างป้ายของ v '
      + 'กฎมีสองข้อ: ถ้าช่วงของโหนดอยู่ข้างใน [l, r] ทั้งก้อน update เรียก applyAdd แล้วหยุดเลย ไม่ลงไปต่อ และก่อนจะลงไปหาลูกทุกครั้งต้อง push ก่อนเสมอ ทั้งใน update และ query '
      + 'ลูกที่ยังเก็บค่าเก่าอยู่ไม่เป็นไร เพราะยังไม่มีใครถามลงไปถึงตรงนั้น update กับ query เดินผ่านโหนดชุดเดียวกัน จึงเป็น O(log N)',
    complexity: 'O(log N) ต่อคำสั่ง',
    Illustration: LazyPropagationIllustration,
    load: () => import('../algorithms/advanced-trees/lazyPropagation'),
  },
  {
    slug: 'fenwick-range-add',
    name: 'Fenwick: range add, point query',
    nameTh: 'เฟนวิก บวกช่วง ถามจุด',
    tags: ['fenwick', 'range add', 'point query', 'difference array', 'อาเรย์ผลต่าง', 'บวกทั้งช่วง', 'ถามค่าจุดเดียว', 'bit'],
    track: 'advanced',
    order: 211,
    lessonSlug: 'fenwick-tree',
    summaryTh: 'บวก x ให้ทั้งช่วง แล้วถามค่าของจุดเดียวใน O(log N) โดยเก็บอาเรย์ผลต่างไว้ใน Fenwick',
    howItWorksTh:
      'ใช้อาเรย์ผลต่าง d[i] = a[i] - a[i - 1] (a[0] = 0) ซึ่ง a[i] = d[1] + ... + d[i] คือ a เป็น prefix sum ของ d บวก x ให้ a[l..r] เปลี่ยน d แค่สองที่ d[l] += x กับ d[r + 1] -= x '
      + 'ตรงกลางขยับขึ้นพร้อมกันทั้งแถบ ผลต่างเลยเท่าเดิม เก็บ d ไว้ใน Fenwick: rangeAdd คือ addAt สองครั้ง (กระโดดขึ้น i += i & -i) ส่วน pointQuery(i) คือ prefix ของ d (กระโดดลง i -= i & -i) '
      + 'ตำแหน่ง r + 1 อาจเป็น N + 1 จึงต้องจอง t ถึง n + 1 โปรแกรมนี้คือตัวอย่างในบทเรียนที่ main ฝังค่าไว้เอง ไม่ต้องใส่ input (a = [0, 0, 0, 0, 0, 0] บวก 3 ให้ [2, 5] แล้วบวก 10 ให้ [4, 6])',
    complexity: 'O(log N) ต่อคำสั่ง',
    Illustration: FenwickRangeAddIllustration,
    load: () => import('../algorithms/advanced-trees/fenwickRangeAdd'),
  },
  {
    slug: 'fenwick-median',
    name: 'Fenwick: kth and running median',
    nameTh: 'เฟนวิก หาตัวที่ k และมีเดียน',
    tags: ['fenwick', 'kth', 'k-th', 'median', 'coordinate compression', 'topBit', 'descent', 'order statistic', 'ย่อค่า', 'ตัวที่ k', 'มีเดียน', 'ไต่ลง'],
    track: 'advanced',
    order: 212,
    lessonSlug: 'fenwick-tree',
    summaryTh: 'Fenwick บนค่าที่ย่อแล้ว นับจำนวนครั้งที่เจอ แล้วไต่ลงทีละบิตเพื่อหาค่าที่น้อยเป็นอันดับ k ใน O(log N)',
    howItWorksTh:
      'ตำแหน่งของ Fenwick เป็นค่าได้ ถ้าย่อค่า (coordinate compression) ให้เป็น 1..m ก่อน แล้ว t นับว่าค่านั้นเจอกี่ครั้ง ใส่ค่าด้วย add(p, 1) '
      + 'หาตัวที่ k ด้วยการไต่ลง: เริ่ม pos = 0 แล้วลอง step เป็นกำลังสองจาก topBit ลงไปถึง 1 ช่อง t[pos + step] ครอบ (pos, pos + step] พอดี ถ้าจำนวนในช่วงนั้นน้อยกว่า k แปลว่าคำตอบอยู่ทางขวา '
      + 'ก็ข้ามทั้งช่วง (pos += step) แล้วหักจำนวนออกจาก k (k -= t[pos]) จบแล้วคำตอบคือตำแหน่ง pos + 1 ใช้ O(log N) โดยไม่ต้อง binary search บน prefix '
      + 'ตัวอย่างนี้ใส่ค่าทีละตัวแล้วพิมพ์ median ตัวล่าง (ตัวที่ (i + 2) / 2) หลังใส่แต่ละตัว',
    complexity: 'O(log N) ต่อค่า',
    Illustration: FenwickMedianIllustration,
    load: () => import('../algorithms/advanced-trees/fenwickMedian'),
  },
  {
    slug: 'segment-tree-bottom-up',
    name: 'Segment tree: bottom-up',
    nameTh: 'เซกเมนต์ทรี แบบ bottom-up',
    tags: ['segment tree', 'bottom-up', 'iterative', 'non-recursive', 'half-open', 'segtree', 'ไม่ใช้ recursion', 'ครึ่งเปิด', 'เซกเมนต์ทรี'],
    track: 'advanced',
    order: 311,
    lessonSlug: 'segment-tree',
    summaryTh: 'segment tree แบบไม่ใช้ recursion ใช้อาเรย์ 2N ใบอยู่ที่ t[n + i] และถามช่วงครึ่งเปิด [l, r) ด้วยการไต่ขึ้น',
    howItWorksTh:
      'วางใบของ a[i] (นับจาก 0) ไว้ที่ t[n + i] แล้วให้ t[v] = t[2v] + t[2v + 1] สำหรับ v จาก n - 1 ลงมาถึง 1 ใช้อาเรย์แค่ 2N '
      + 'update: แก้ใบ แล้วเดิน i /= 2 ขึ้นไปคิดใหม่จนถึงราก '
      + 'query ช่วงครึ่งเปิด [l, r): ให้ l กับ r ไต่ขึ้นพร้อมกัน ถ้า l เป็นลูกขวา (เลขคี่) แปลว่าพ่อของมันคลุมเกินออกไปทางซ้าย เลยหยิบ t[l] ไว้แล้วขยับ l ไปทางขวาหนึ่งช่อง '
      + 'ฝั่ง r ก็ทำกลับกัน หยิบ t[r - 1] เมื่อ r เป็นเลขคี่ แล้วทั้งสองขึ้นชั้นบน (l /= 2, r /= 2) จนบรรจบ ภาพนี้จำกัด N ให้เป็นกำลังของสองเพื่อให้ต้นไม้ที่วาดสมบูรณ์',
    complexity: 'O(log N) ต่อคำสั่ง',
    Illustration: SegmentTreeBottomUpIllustration,
    load: () => import('../algorithms/advanced-trees/segmentTreeBottomUp'),
  },
];
