import type { VisualizerEntry } from '../types';
import { MonotonicStackIllustration } from '../illustrations/strings';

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
];
