import { FibMemoIllustration, MinCostStonesIllustration, LisIllustration } from '../illustrations/dp-search';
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
  {
    slug: 'min-cost-stones',
    name: 'Min-cost stones',
    nameTh: 'หินเหยียบค่าน้อยที่สุด',
    tags: ['min cost', 'stones', 'frog', 'dp', 'dynamic programming', 'tabulation', 'min', 'หิน', 'กบ', 'ค่าใช้จ่ายน้อยที่สุด', 'ก้าวสุดท้าย'],
    track: 'intermediate',
    order: 413,
    lessonSlug: 'dp-basics',
    summaryTh: 'dp ค่าน้อยที่สุดบนแถวหิน: ก้าวสุดท้ายมาจากก้อนก่อนหน้าหนึ่งหรือสองก้อน เลือกทางที่ถูกกว่า',
    howItWorksTh:
      'โครงเดียวกับขึ้นบันได แต่เปลี่ยนจากการบวกจำนวนวิธีเป็น min dp[i] คือค่าใช้จ่ายน้อยที่สุดที่จะไปยืนบนก้อน i รวมค่าเหยียบก้อน i '
      + 'ถามว่า "ก้าวสุดท้ายมาจากไหน" มาจากก้อน i - 1 หรือก้อน i - 2 เลยเลือกทางที่ถูกกว่า dp[i] = c[i] + min(dp[i-1], dp[i-2]) '
      + 'ในภาพช่องสีม่วงคือสองช่องที่ถูกอ่าน ช่องสีน้ำเงินคือช่องที่กำลังเติม base case คือ dp[0] = c[0] กับ dp[1] = c[0] + c[1] '
      + 'เติมจาก i = 2 ไปถึง n - 1 คำตอบคือ dp[n - 1] ใช้เวลา O(n)',
    complexity: 'O(n)',
    Illustration: MinCostStonesIllustration,
    load: () => import('../algorithms/dp-search/minCostStones'),
  },
  {
    slug: 'lis-quadratic',
    name: 'Longest increasing subsequence O(n²)',
    nameTh: 'LIS แบบ O(n²)',
    tags: ['lis', 'longest increasing subsequence', 'subsequence', 'dp', 'dynamic programming', 'n^2', 'ลำดับย่อยเพิ่มขึ้นยาวที่สุด', 'ลำดับย่อย'],
    track: 'intermediate',
    order: 414,
    lessonSlug: 'dp-basics',
    summaryTh: 'ความยาว LIS ที่จบที่แต่ละตัว: เทียบกับตัวก่อนหน้าทุกตัวที่น้อยกว่า แล้วเอาค่ามากสุดของทั้งตาราง',
    howItWorksTh:
      'dp[i] คือความยาว LIS ที่ จบที่ตัว i พอดี เริ่มทุกช่องเป็น 1 เพราะอย่างน้อยก็มี a[i] ตัวเดียว '
      + 'ตัวก่อนหน้า a[i] ใน subsequence คือ a[j] บางตัวที่ j < i และ a[j] < a[i] จึงไล่ j ทุกตัวแล้วอัปเดต dp[i] = max(dp[i], dp[j] + 1) '
      + 'ในภาพช่องสีน้ำเงินคือ dp[i] ที่กำลังคิด ช่องสีม่วงคือ a[j], a[i] และ dp[j] ที่กำลังอ่าน '
      + 'คำตอบคือค่ามากสุดของทุก dp[i] (ไม่ใช่ dp[n - 1]) เพราะ LIS จบที่ตัวไหนก็ได้ ใช้เวลา O(n²)',
    complexity: 'O(n²)',
    Illustration: LisIllustration,
    load: () => import('../algorithms/dp-search/lisQuadratic'),
  },
];
