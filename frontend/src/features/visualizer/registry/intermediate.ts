import { GreedyIllustration, MergeSortIllustration } from '../illustrations/intermediate';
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
  {
    slug: 'divide-and-conquer',
    name: 'Merge sort (divide and conquer)',
    nameTh: 'เมิร์จซอร์ต (แบ่งแล้วชนะ)',
    tags: ['merge sort', 'เมิร์จซอร์ต', 'divide and conquer', 'แบ่งแยกแล้วเอาชนะ', 'divide', 'conquer', 'combine', 'recursion', 'เรียงลำดับ', 'sorting'],
    track: 'intermediate',
    order: 210,
    lessonSlug: 'divide-and-conquer',
    summaryTh: 'เรียงอาเรย์ด้วยการผ่าครึ่ง เรียงสองครึ่ง แล้วรวมสองครึ่งที่เรียงแล้วเข้าด้วยกัน',
    howItWorksTh:
      'Divide and conquer มีสามขั้น แบ่ง (divide) แก้ (conquer) และรวม (combine) mergeSort(l, r) เรียง a[l, r) โดยถ้า r - l <= 1 ก็เป็น base case '
      + 'เรียงอยู่แล้ว ไม่งั้นแบ่งที่ m = (l + r) / 2 เรียกตัวเองกับครึ่งซ้ายและครึ่งขวา (แถบ calls ในภาพคือ recursion ที่ยังเปิดอยู่) '
      + 'พอสองครึ่งเรียงแล้วก็ merge: มีตัวชี้ i ที่หัวครึ่งซ้าย j ที่หัวครึ่งขวา หยิบตัวที่น้อยกว่าใส่ buf[k++] ทีละตัว (เท่ากันหยิบซ้ายก่อน เลยเป็น stable) '
      + 'ครึ่งไหนหมดก็ใส่ที่เหลือของอีกครึ่งต่อท้าย แล้วคัดลอก buf กลับเข้า a แท่งเขียวใต้อาเรย์คือช่วงที่เรียงแล้ว '
      + 'ต้นไม้ recursion สูง log n ชั้น แต่ละชั้น merge รวมกัน O(n) จึงได้ O(n log n)',
    complexity: 'O(n log n)',
    Illustration: MergeSortIllustration,
    load: () => import('../algorithms/intermediate/mergeSort'),
  },
];
