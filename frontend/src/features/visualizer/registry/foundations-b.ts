import { RecursionIllustration } from '../illustrations/foundations-b';
import type { VisualizerEntry } from '../types';

/**
 * Wave W2 foundations-b (Foundations): recursion tree (recursion), binary exponentiation (binary-exponentiation), bitmask subsets (bitmasks), set/map/priority_queue (set-map-pq).
 * Only this wave edits this file; illustrations go in ../illustrations/foundations-b.tsx.
 * How to add an entry: ../ADDING_AN_ALGORITHM.md.
 */
export const entries: VisualizerEntry[] = [
  {
    slug: 'recursion',
    name: 'Recursion tree',
    nameTh: 'ต้นไม้การเรียกซ้ำ (recursion)',
    tags: ['recursion', 'recursive', 'call stack', 'backtracking', 'subsets', 'factorial', 'hanoi', 'tower of hanoi', 'base case', 'เรียกซ้ำ', 'รีเคอร์ชัน', 'ฟังก์ชันเรียกตัวเอง', 'เซตย่อย', 'หอคอยฮานอย'],
    track: 'foundations',
    order: 310,
    lessonSlug: 'recursion',
    summaryTh: 'ดูว่าฟังก์ชันที่เรียกตัวเองแตกเป็นต้นไม้ของการเรียก และ call stack ซ้อนกันกี่ชั้น',
    howItWorksTh:
      'ทุกครั้งที่ฟังก์ชันเรียกตัวเอง จะเกิดโหนดใหม่ในต้นไม้ และมี stack frame ใหม่วางบนสุดของ call stack โหนดที่กรอบหนาคือการเรียกที่กำลังทำงานอยู่ (บนสุดของ stack) '
      + 'โหนดกรอบเส้นประคือการเรียกที่หยุดรอลูกของมันอยู่ในกอง ส่วนโหนดที่ return แล้วจะโชว์ค่าที่ได้ ลองเลือก factorial ดูการลงไปถึง base case แล้วค่อย return กลับขึ้นมาทีละชั้น '
      + 'เลือก subsets ดูท่า เลือก → เรียกต่อ → ย้อนกลับ (backtracking) ที่ใบทั้ง 2^n ใบคือ subset ทุกชุด และเลือก hanoi ดูว่าทำไมการย้ายจาน n ใบถึงใช้ 2^n - 1 ครั้ง',
    complexity: 'factorial O(n) calls · subsets O(2^n) · hanoi O(2^n)',
    Illustration: RecursionIllustration,
    load: () => import('../algorithms/foundations-b/recursionTree'),
  },
];
