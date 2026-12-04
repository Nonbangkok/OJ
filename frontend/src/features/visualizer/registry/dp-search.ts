import { FibMemoIllustration } from '../illustrations/dp-search';
import type { VisualizerEntry } from '../types';

/**
 * Wave W9 dp-search (Intermediate): the remaining dp-basics programs, the state-space-search programs
 * beyond backtracking (water-jug BFS, meet in the middle) and divide-and-conquer's maximum subarray.
 * Only this wave edits this file; illustrations go in ../illustrations/dp-search.tsx.
 * How to add an entry: ../ADDING_AN_ALGORITHM.md.
 */
export const entries: VisualizerEntry[] = [
  {
    slug: 'fib-memo',
    name: 'Fibonacci with memoisation',
    nameTh: 'ฟีโบนัชชีแบบ memoisation',
    tags: ['fibonacci', 'fib', 'memo', 'memoisation', 'memoization', 'recursion', 'dp', 'dynamic programming', 'top-down', 'ฟีโบนัชชี', 'ตารางจำค่า', 'ปัญหาย่อยซ้ำ'],
    track: 'intermediate',
    order: 411,
    lessonSlug: 'dp-basics',
    summaryTh: 'recursion ของ Fibonacci ที่จดคำตอบไว้ในสมุด memo ครั้งที่สองเจอปัญหาเดิมก็หยิบมาใช้เลย',
    howItWorksTh:
      'fib แบบตรงตามนิยามเรียกซ้ำปัญหาย่อยตัวเดิมเป็นพัน ๆ ครั้ง ต้นไม้การเรียกเลยโตแบบ exponential '
      + 'Memoisation เพิ่มอาเรย์ memo ที่ทุกช่องเป็น -1 (ยังไม่เคยคิด) ก่อนคำนวณ fib(n) ให้ดู memo[n] ก่อน ถ้าไม่ใช่ -1 ก็คืนค่านั้นเลย '
      + 'ในภาพโหนดเส้นประคือ memo hit ที่ถูกตัดกิ่งทิ้ง ถ้ายังเป็น -1 ก็เรียก fib(n - 1) กับ fib(n - 2) แล้วจดผลรวมลง memo[n] ก่อนคืนค่า '
      + 'แต่ละ n ถูกคิดจริงครั้งเดียว เหลือปัญหาย่อยที่ต่างกันแค่ n + 1 ตัว เวลารวมจึงเป็น O(n)',
    complexity: 'O(n)',
    Illustration: FibMemoIllustration,
    load: () => import('../algorithms/dp-search/fibMemo'),
  },
];
