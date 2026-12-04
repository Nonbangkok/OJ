import type { VisualizerEntry } from '../types';
import { MonotonicQueueIllustration, MonotonicStackIllustration } from '../illustrations/strings';

/**
 * Wave W5 intermediate-b (Intermediate): monotonic stack and queue (monotonic-stack-queue), sweep line (sweep-line), KMP, Z-function and rolling hash (string-algorithms).
 * Only this wave edits this file; illustrations go in ../illustrations/strings.tsx.
 * How to add an entry: ../ADDING_AN_ALGORITHM.md.
 */
export const entries: VisualizerEntry[] = [
  {
    slug: 'monotonic-stack',
    name: 'Monotonic stack',
    nameTh: 'โมโนโทนิกสแต็ก',
    tags: ['monotonic stack', 'stack', 'สแต็ก', 'next greater element', 'nge', 'ตัวถัดไปที่มากกว่า', 'pop'],
    track: 'intermediate',
    order: 810,
    lessonSlug: 'monotonic-stack-queue',
    summaryTh: 'หาตัวแรกทางขวาที่มากกว่าของทุกตำแหน่ง โดยใช้ stack ที่ทิ้งตัวที่ไม่มีวันเป็นคำตอบ',
    howItWorksTh:
      'เดินจากซ้ายไปขวา แล้วถือ stack ของ "ดัชนี" ที่ยังรอคำตอบอยู่ พอตัวใหม่ a[i] เดินมา ให้ดูที่ยอด stack '
      + 'ถ้า a[ยอด] < a[i] แปลว่า a[i] คือตัวแรกทางขวาที่มากกว่าของตัวนั้นพอดี จดคำตอบลง nge แล้ว pop ออก ทำซ้ำจนยอดไม่เตี้ยกว่า a[i] '
      + 'แล้วค่อย push i ลงไปรอคำตอบของตัวเอง ค่าใน stack จากล่างขึ้นบนจึงไม่เพิ่มขึ้นเลย '
      + 'ทุกดัชนีถูก push ครั้งเดียวและ pop ได้ไม่เกินครั้งเดียว งานรวมเลยเป็น O(N) ตัวที่ค้างตอนจบไม่มีใครมากกว่า จึงได้ -1',
    complexity: 'O(N)',
    Illustration: MonotonicStackIllustration,
    load: () => import('../algorithms/strings/monotonicStack'),
  },
  {
    slug: 'monotonic-queue',
    name: 'Monotonic queue (sliding window maximum)',
    nameTh: 'โมโนโทนิกคิว (ค่ามากสุดในหน้าต่าง)',
    tags: ['monotonic queue', 'deque', 'ดีคิว', 'sliding window maximum', 'sliding window', 'หน้าต่างเลื่อน', 'ค่ามากสุด', 'pop_back', 'pop_front'],
    track: 'intermediate',
    order: 811,
    lessonSlug: 'monotonic-stack-queue',
    summaryTh: 'หาค่ามากสุดของทุกหน้าต่างยาว K ด้วย deque ของดัชนีที่ค่าลดลงเรื่อย ๆ',
    howItWorksTh:
      'ถ้ามี j < i และ a[j] <= a[i] แล้ว a[j] ไม่มีวันเป็นค่ามากสุดของหน้าต่างไหนอีกเลย เพราะ i มาทีหลังและออกทีหลัง '
      + 'เราเลยเก็บ deque ของดัชนีที่ค่า a[] ลดลงอย่างเคร่งครัดจากหน้าไปหลัง ตัวใหม่ i เข้าทางหลัง: pop_back ทุกตัวที่ค่า <= a[i] ก่อน แล้ว push_back(i) '
      + 'ตัวหน้าสุดหมดอายุเมื่อดัชนีหลุดหน้าต่าง [i-k+1, i] ก็ pop_front ค่ามากสุดของหน้าต่างคือ a[dq.front()] เสมอ '
      + 'ทุกดัชนีเข้า deque ครั้งเดียวและออกได้ครั้งเดียว (ไม่ทางหน้าก็ทางหลัง) รวมแล้ว O(N)',
    complexity: 'O(N)',
    Illustration: MonotonicQueueIllustration,
    load: () => import('../algorithms/strings/monotonicQueue'),
  },
];
