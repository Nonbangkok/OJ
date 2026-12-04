import { BinaryExponentiationIllustration, BitmaskIllustration, RecursionIllustration } from '../illustrations/foundations-b';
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
  {
    slug: 'binary-exponentiation',
    name: 'Binary exponentiation',
    nameTh: 'ยกกำลังเร็ว (binary exponentiation)',
    tags: ['binary exponentiation', 'fast power', 'power mod', 'modular exponentiation', 'a^b mod m', 'pow', 'ยกกำลังเร็ว', 'ยกกำลังแบบ mod', 'ยกกำลัง', 'บิต'],
    track: 'foundations',
    order: 610,
    lessonSlug: 'binary-exponentiation',
    summaryTh: 'หา a^b mod m ใน O(log b) ด้วยการเดินบิตของ b แล้วยกกำลังสองของ a ซ้ำ ๆ',
    howItWorksTh:
      'แทนที่จะคูณ a ไป b ครั้ง เรามองเลขฐานสองของ b เช่น 13 = 1101 แปลว่า a^13 = a^8 · a^4 · a^1 ค่า a^1, a^2, a^4, a^8, ... ได้จากการยกกำลังสองตัวก่อนหน้า '
      + 'ในลูปเราเดินบิตของ b จากขวาไปซ้าย (b >>= 1) บิตขวาสุดเป็น 1 ก็คูณ a^(2^i) ตัวนั้นเข้า result แล้วยกกำลังสอง a เตรียมไว้สำหรับบิตถัดไป '
      + 'ทุกครั้งที่คูณจะ mod ไว้เสมอ เลขเลยไม่โตเกิน m จำนวนรอบเท่ากับจำนวนบิตของ b คือแค่ราว log2(b) ถึง 60 รอบสำหรับ b ถึง 10^18',
    complexity: 'O(log b)',
    Illustration: BinaryExponentiationIllustration,
    load: () => import('../algorithms/foundations-b/binaryExponentiation'),
  },
  {
    slug: 'bitmask-subsets',
    name: 'Bitmask subsets',
    nameTh: 'ไล่เซตย่อยด้วยบิตมาสก์ (bitmask)',
    tags: ['bitmask', 'bit mask', 'mask', 'subsets', 'subset enumeration', 'bit manipulation', 'popcount', 'ctz', 'บิตมาสก์', 'มาสก์', 'เซตย่อย', 'บิต', 'ไล่ทุกเซตย่อย'],
    track: 'foundations',
    order: 620,
    lessonSlug: 'bitmasks',
    summaryTh: 'ใช้จำนวนเต็มตัวเดียวแทนเซต แล้วไล่ mask 0 ถึง 2^n - 1 เพื่อไล่เซตย่อยทุกชุด',
    howItWorksTh:
      'ถ้ามีของ n ชิ้น ให้บิตที่ i ของ mask เป็น 1 แปลว่าเลือกชิ้นที่ i เซตย่อยทั้ง 2^n ชุดก็คือ mask 0, 1, 2, ..., 2^n - 1 พอดี ไล่ด้วยลูปเดียว '
      + 'แบบตรง ๆ ในแต่ละ mask เราเช็กทุกบิตด้วย (mask >> i) & 1 แล้วบวก w[i] เฉพาะบิตที่เปิดอยู่ ใช้ O(2^n · n) '
      + 'แบบต่อยอดใช้ว่า mask & (mask - 1) คือ mask ที่ตัดบิตต่ำสุดออก และคำนวณมันไว้แล้ว เลยได้ sumOf[mask] = sumOf[mask & (mask - 1)] + w[low] ใน O(1) รวมเป็น O(2^n) '
      + 'ท่านี้ใช้ได้เมื่อ n ราว 20 หรือน้อยกว่า',
    complexity: 'O(2^n · n) direct, O(2^n) incremental',
    Illustration: BitmaskIllustration,
    load: () => import('../algorithms/foundations-b/bitmaskSubsets'),
  },
];
