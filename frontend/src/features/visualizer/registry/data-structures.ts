import {
  ArrayStackIllustration, DynamicArrayIllustration, HeapOperationsIllustration, RingBufferIllustration, ShiftingElementsIllustration,
} from '../illustrations/data-structures';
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
  {
    slug: 'shifting-elements',
    name: 'Insert & erase by shifting',
    nameTh: 'แทรกและลบด้วยการเลื่อนข้อมูล',
    tags: ['vector', 'insert', 'erase', 'shift', 'shifting', 'two pointers', 'remove', 'in-place', 'เลื่อนข้อมูล', 'แทรก', 'ลบ', 'สองพอยน์เตอร์', 'CP::vector'],
    track: 'data-structures',
    order: 220,
    lessonSlug: 'shifting-elements',
    summaryTh: 'สมาชิกใน vector ต้องเรียงติดกัน จะแทรกหรือลบตรงกลางก็ต้องเลื่อนตัวที่เหลือไปเปิดช่องหรืออุดรู',
    howItWorksTh:
      'ใน CP::vector ของจริงต้องอยู่ที่ดัชนี 0 ถึง mSize - 1 ติดกัน ห้ามมีรู เลยต้องเลื่อนข้อมูลทุกครั้งที่ลบหรือแทรกตรงกลาง '
      + 'ลบที่ pos: ให้ทุกตัวทางขวาขยับมาซ้ายหนึ่งช่อง โดยเดินลูปจากซ้ายไปขวา (mData[i] = mData[i + 1]) แล้วลด mSize ถ้าเดินกลับทิศจะเขียนทับตัวที่ยังไม่ได้ย้าย '
      + 'แทรก x ที่ pos: copy x เก็บใน value ก่อน (เผื่อ x ชี้เข้าอาเรย์ตัวเอง) ensureCapacity(mSize + 1) ขอที่ก่อน แล้วเลื่อนทุกตัวตั้งแต่ pos ไปทางขวา โดยเดินจากขวาไปซ้าย เริ่มจากตัวท้ายสุด จากนั้นวาง value ลง mData[pos] แล้วเพิ่ม mSize '
      + 'ทั้งสองอย่างใช้ O(mSize - pos) ถ้าต้องลบหลายตัวให้ใช้สองพอยน์เตอร์ r อ่านทุกตัว w ชี้ช่องถัดไปที่จะเขียน ตัวที่เก็บไว้ถูกเขียนลง w ตัวที่ทิ้งก็ข้ามไป ทุกตัวถูกอ่านครั้งเดียว รวมเป็น O(n) ไม่ว่าจะลบกี่ตัว',
    complexity: 'O(n) per insert / erase',
    Illustration: ShiftingElementsIllustration,
    load: () => import('../algorithms/data-structures/shiftingElements'),
  },
  {
    slug: 'array-stack',
    name: 'Stack on an array (CP::stack)',
    nameTh: 'สแตกบนอาเรย์ (stack)',
    tags: ['stack', 'array stack', 'push', 'pop', 'top', 'LIFO', 'mSize', 'ensureCapacity', 'สแตก', 'กองซ้อน', 'ท็อป', 'CP::stack'],
    track: 'data-structures',
    order: 310,
    lessonSlug: 'array-stack',
    summaryTh: 'ตัวล่างสุดอยู่ที่ mData[0] ส่วน top อยู่ท้ายอาเรย์ push กับ pop ทำที่ปลายเดียว ไม่ต้องเลื่อนอะไรเลย',
    howItWorksTh:
      'CP::stack ใช้ฟิลด์ชุดเดียวกับ vector คือ mData, mCap, mSize ตัวล่างสุดของสแตกอยู่ที่ mData[0] และ top อยู่ที่ mData[mSize - 1] เสมอ '
      + 'ที่ต้องวาง top ไว้ท้ายอาเรย์ก็เพราะ push กับ pop จะได้ทำที่ปลายอาเรย์ ไม่ต้องเลื่อนข้อมูล '
      + 'push(x): ensureCapacity(mSize + 1) ขอที่ก่อน แล้วเขียน mData[mSize] = x แล้วเพิ่ม mSize ส่วน pop(): แค่ลด mSize ค่าเก่าในช่องนั้นยังค้างอยู่ เดี๋ยว push ครั้งหน้าก็เขียนทับเอง '
      + 'ตัวที่ k นับจาก top (k = 0 คือ top เอง) อยู่ที่ mData[mSize - 1 - k] ทุกอย่างเป็น O(1) (push เป็น amortized เหมือน vector)',
    complexity: 'O(1) per operation',
    Illustration: ArrayStackIllustration,
    load: () => import('../algorithms/data-structures/arrayStack'),
  },
  {
    slug: 'ring-buffer',
    name: 'Queue as a ring buffer (CP::queue)',
    nameTh: 'คิวแบบวงกลม (ring buffer)',
    tags: ['queue', 'ring buffer', 'circular buffer', 'mFront', 'modulo', 'push', 'pop', 'expand', 'คิว', 'วงกลม', 'วงแหวน', 'CP::queue'],
    track: 'data-structures',
    order: 410,
    lessonSlug: 'ring-buffer',
    summaryTh: 'ไม่เลื่อนข้อมูลตอน pop แต่เลื่อนจุดเริ่มต้น mFront แล้วมองอาเรย์เป็นวงกลม',
    howItWorksTh:
      'ถ้าเก็บคิวไว้ในอาเรย์โดยให้ตัวหน้าอยู่ที่ mData[0] เสมอ ทุกครั้งที่ pop ต้องเลื่อนทุกตัวมาทางซ้าย เป็น O(n) ต่อครั้ง ทางแก้คืออย่าเลื่อนข้อมูล ให้เลื่อนจุดเริ่มต้นแทน '
      + 'CP::queue มีฟิลด์ mFront บอกว่าตัวหน้าสุดอยู่ช่องไหน และมองอาเรย์เป็นวงกลม ช่องถัดจาก mCap - 1 วนกลับไปที่ 0 สมาชิกตัวที่ i ของคิวอยู่ที่ (mFront + i) % mCap '
      + 'push เขียนลงช่องว่างถัดจากตัวท้ายที่ (mFront + mSize) % mCap หลัง ensureCapacity ส่วน pop แค่ mFront = (mFront + 1) % mCap แล้วลด mSize ไม่ต้องย้ายอะไรเลย ทั้งคู่จึงเป็น O(1) '
      + 'ตอนที่ที่ว่างไม่พอ expand จะจองอาเรย์ใหม่ใหญ่เป็นสองเท่า แล้วคัดลอกตามลำดับของคิว (mData[(mFront + i) % mCap]) ไปไว้ที่ arr[i] จากนั้นตั้ง mFront = 0 คิวเลยเรียงตรงตั้งแต่ช่อง 0 ในอาเรย์ใหม่เสมอ',
    complexity: 'O(1) per operation',
    Illustration: RingBufferIllustration,
    load: () => import('../algorithms/data-structures/ringBuffer'),
  },
  {
    slug: 'heap-operations',
    name: 'Heap: build-heap and update key',
    nameTh: 'ฮีป: สร้างฮีปจากอาเรย์และเปลี่ยนค่ากลางฮีป',
    tags: ['heap', 'build heap', 'heapify', 'update key', 'fixUp', 'fixDown', 'priority queue', 'mLess', 'ฮีป', 'สร้างฮีป', 'เปลี่ยนค่า', 'CP::priority_queue'],
    track: 'data-structures',
    order: 520,
    lessonSlug: 'heap-operations',
    summaryTh: 'ซ่อมฮีปด้วย fixUp กับ fixDown: สร้างฮีปจากอาเรย์ใด ๆ ใน O(n) และเปลี่ยนค่าตรงกลางฮีปใน O(log n)',
    howItWorksTh:
      'ถ้าแก้โหนดเดียวแล้วฮีปเสีย มันเสียได้แค่สองแบบ คือโหนดนั้นสำคัญเกินพ่อ (ต้องลอยขึ้นด้วย fixUp) หรือสำคัญน้อยกว่าลูก (ต้องจมลงด้วย fixDown) ไม่มีทางเป็นทั้งสองแบบพร้อมกัน '
      + 'เปลี่ยนค่า mData[i] แล้วเรียก fixUp(i) ตามด้วย fixDown(i) จะมีแค่ตัวเดียวที่ขยับจริง ใช้ O(log n) '
      + 'สร้างฮีปจากอาเรย์ใด ๆ ที่มี mSize ตัว: for (size_t i = mSize / 2; i-- > 0; ) fixDown(i); เริ่มจากโหนดสุดท้ายที่มีลูก (ใบเป็นฮีปขนาดหนึ่งอยู่แล้ว) แล้วไล่ขึ้นไปถึงราก พอถึงโหนดไหน ลูกทั้งสองก็เป็นฮีปที่ถูกต้องแล้ว fixDown ครั้งเดียวพอ '
      + 'รวมแล้วใช้ O(n) ไม่ใช่ O(n log n) เพราะโหนดส่วนใหญ่อยู่ชั้นล่างที่จมได้แค่ไม่กี่ขั้น ใช้รวมสองฮีปได้โดยต่ออาเรย์ก่อนแล้วสร้างฮีปใหม่ การเทียบทุกครั้งผ่าน mLess(a, b)',
    complexity: 'build O(n), update O(log n)',
    Illustration: HeapOperationsIllustration,
    load: () => import('../algorithms/data-structures/heapOperations'),
  },
];
