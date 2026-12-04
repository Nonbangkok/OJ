import { DynamicArrayIllustration } from '../illustrations/data-structures';
import type { VisualizerEntry } from '../types';

/**
 * Wave W8 data-structures (Data Structures (CP::)): dynamic array (dynamic-array), shifting elements (shifting-elements), array stack (array-stack), ring buffer (ring-buffer), heap operations (heap-operations).
 * Pair ordering (operator-overloading) is skipped: that lesson shows no steppable code for operator< (see the W8 report).
 * Only this wave edits this file; illustrations go in ../illustrations/data-structures.tsx.
 * How to add an entry: ../ADDING_AN_ALGORITHM.md.
 */
export const entries: VisualizerEntry[] = [
  {
    slug: 'dynamic-array',
    name: 'Dynamic array (CP::vector)',
    nameTh: 'อาเรย์ที่โตเองได้ (vector)',
    tags: ['vector', 'dynamic array', 'push_back', 'capacity', 'mCap', 'mSize', 'ensureCapacity', 'expand', 'amortized', 'อาเรย์', 'เวกเตอร์', 'ขยายเป็นสองเท่า', 'CP::vector'],
    track: 'data-structures',
    order: 210,
    lessonSlug: 'dynamic-array',
    summaryTh: 'push_back ใส่ท้ายอาเรย์ ถ้าที่เต็มก็จองอาเรย์ใหม่ใหญ่เป็นสองเท่าแล้วย้ายข้อมูลไป',
    howItWorksTh:
      'CP::vector เก็บข้อมูลในอาเรย์ mData ที่จองไว้บน heap แล้วจดตัวเลขไว้สองตัว mCap คืออาเรย์จุได้กี่ช่อง mSize คือตอนนี้ใช้จริงกี่ช่อง ของจริงอยู่ที่ดัชนี 0 ถึง mSize - 1 ส่วนที่เหลือเป็นที่ว่างสำรอง '
      + 'ก่อนเขียนอะไรลงอาเรย์ต้องเรียก ensureCapacity ก่อนเสมอ ถ้า capacity ที่ขอมากกว่า mCap ก็เรียก expand: new T[capacity]() จองอาเรย์ใหม่ คัดลอก mSize ตัวแรกไปทีละตัว delete[] อาเรย์เก่าทิ้ง แล้วให้ mData ชี้อาเรย์ใหม่ '
      + 'งานนี้ใช้ O(n) แต่ ensureCapacity ขยายเป็น สองเท่า ไม่ใช่ทีละช่อง การย้ายจึงเกิดตอนขนาด 1, 2, 4, 8, ... เท่านั้น รวมแล้วย้ายไม่เกิน 2n ตัว push_back แต่ละครั้งเลยเฉลี่ย O(1) (amortized) '
      + 'clear() แค่ตั้ง mSize = 0 อาเรย์และ mCap ยังอยู่เท่าเดิม',
    complexity: 'push_back amortized O(1)',
    Illustration: DynamicArrayIllustration,
    load: () => import('../algorithms/data-structures/dynamicArray'),
  },
];
