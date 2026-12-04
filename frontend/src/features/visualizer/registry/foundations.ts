import { TwoPointersIllustration } from '../illustrations/foundations';
import type { VisualizerEntry } from '../types';

/**
 * Wave W1 foundations-a (Foundations): sorting (containers-sorting), two pointers (two-pointers), sliding window (sliding-window), binary search on the answer (binary-search-answer).
 * Only this wave edits this file; illustrations go in ../illustrations/foundations.tsx.
 * How to add an entry: ../ADDING_AN_ALGORITHM.md.
 */
export const entries: VisualizerEntry[] = [
  {
    slug: 'two-pointers',
    name: 'Two pointers: pair sum',
    nameTh: 'สองพอยน์เตอร์: หาคู่ที่รวมได้ X',
    tags: ['two pointers', 'สองพอยน์เตอร์', 'พอยน์เตอร์', 'pair sum', 'two sum', 'คู่ที่รวมกัน', 'sorted array', 'อาเรย์ที่เรียงแล้ว', 'l r'],
    track: 'foundations',
    order: 510,
    lessonSlug: 'two-pointers',
    summaryTh: 'หาคู่ในอาเรย์ที่เรียงแล้วที่รวมกันได้ X โดยให้ l กับ r เดินเข้าหากัน ทิ้งตัวที่หมดหวังทีละตัว',
    howItWorksTh:
      'ถ้าลองทุกคู่จะได้ O(N^2) แต่อาเรย์เรียงแล้ว เลยตั้ง l = 0 ที่ซ้ายสุดกับ r = n - 1 ที่ขวาสุด แล้วดู sum = a[l] + a[r] '
      + 'ถ้า sum น้อยกว่า X แปลว่า a[l] เล็กเกินไป เพราะตัวที่เหลือทั้งหมดไม่เกิน a[r] ผลรวมจึงไม่มีทางถึง X ทิ้ง a[l] ได้เลย ขยับ l++ '
      + 'ถ้า sum มากกว่า X ก็กลับกัน a[r] ใหญ่เกินไป ขยับ r-- ถ้าเท่ากับ X ก็เจอคู่แล้ว '
      + 'ทุกครั้งที่ขยับ เราพิสูจน์ได้ว่าตัวที่ทิ้งไม่มีคู่ที่ใช้ได้เหลืออยู่ จึงไม่พลาดคำตอบ และ l กับ r ขยับรวมกันไม่เกิน n ครั้ง เลยเป็น O(N)',
    complexity: 'O(n)',
    Illustration: TwoPointersIllustration,
    load: () => import('../algorithms/foundations/twoPointers'),
  },
];
