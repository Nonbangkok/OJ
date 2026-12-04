import { KruskalIllustration, MatrixPowerIllustration, PrimDenseIllustration, PrimIllustration } from '../illustrations/advanced';
import type { VisualizerEntry } from '../types';

/**
 * Wave W6 advanced-a (Advanced): Kruskal + DSU and Prim (mst), matrix exponentiation (matrix-exponentiation).
 * Only this wave edits this file; illustrations go in ../illustrations/advanced.tsx.
 * How to add an entry: ../ADDING_AN_ALGORITHM.md.
 */
export const entries: VisualizerEntry[] = [
  {
    slug: 'kruskal-dsu',
    name: 'Kruskal with DSU',
    nameTh: 'Kruskal กับ DSU',
    tags: [
      'kruskal', 'dsu', 'union find', 'disjoint set', 'mst', 'minimum spanning tree', 'spanning tree',
      'path compression', 'union by size', 'ต้นไม้แบบทอดข้าม', 'ต้นไม้ที่ถูกที่สุด', 'ยูเนียนไฟนด์', 'คลัสคัล',
    ],
    track: 'advanced',
    order: 110,
    lessonSlug: 'mst',
    summaryTh: 'เรียงเส้นจากถูกไปแพง แล้วหยิบเส้นที่ไม่ทำให้เกิดวง โดยใช้ DSU เช็กว่าสองจุดอยู่กลุ่มเดียวกันไหม',
    howItWorksTh:
      'Kruskal เริ่มจากทุกจุดเป็นกลุ่มของตัวเอง แล้ว sort เส้นจากถูกไปแพง ไล่ทีละเส้นแล้วถามว่าสองปลายอยู่คนละกลุ่มไหม '
      + 'ถ้าคนละกลุ่มก็หยิบเส้นนั้นแล้วรวมสองกลุ่มเข้าด้วยกัน ถ้าอยู่กลุ่มเดียวกันแล้วแปลว่าเส้นนี้จะทำให้เกิดวง ข้ามไป '
      + 'การเช็กและการรวมกลุ่มทำด้วย DSU: find หาหัวหน้ากลุ่มพร้อมทำ path compression (ให้ทุกจุดบนทางชี้ตรงไปหาหัวหน้า) '
      + 'และ unite ใช้ union by size (กลุ่มเล็กไปเกาะกลุ่มใหญ่) ครบ N - 1 เส้นเมื่อไรก็หยุดได้ ผลที่ได้คือ MST ราคารวมน้อยที่สุด',
    complexity: 'O(M log M)',
    Illustration: KruskalIllustration,
    load: () => import('../algorithms/advanced/kruskalDsu'),
  },
  {
    slug: 'prim',
    name: 'Prim (MST)',
    nameTh: 'Prim',
    tags: [
      'prim', 'mst', 'minimum spanning tree', 'spanning tree', 'priority queue', 'heap', 'greedy',
      'ต้นไม้แบบทอดข้าม', 'ต้นไม้ที่ถูกที่สุด', 'พริม', 'cut property',
    ],
    track: 'advanced',
    order: 111,
    lessonSlug: 'mst',
    summaryTh: 'ปลูกต้นไม้จากจุดเดียว แล้วหยิบเส้นที่ถูกที่สุดที่ต่อจากต้นไม้ออกไปหาจุดใหม่ทีละเส้น',
    howItWorksTh:
      'Prim ปลูกต้นไม้จากจุด 1 แล้วค่อย ๆ ขยาย ทุกรอบหยิบเส้นที่ถูกที่สุดที่ต่อจากต้นไม้ออกไปหาจุดที่ยังไม่อยู่ในต้นไม้ '
      + 'ซึ่งตรงกับ cut property เลย (ต้นไม้ตอนนี้เป็นฝั่ง A ที่เหลือเป็นฝั่ง B) ใช้ min-heap ของ (ราคาเส้น, จุด) แบบเดียวกับ Dijkstra '
      + 'แต่ค่าที่ใส่ใน heap คือราคาของเส้นเดียว ไม่ใช่ระยะสะสม ตอนหยิบถ้าจุดนั้นอยู่ในต้นไม้แล้วก็เป็นของเก่า ข้ามไป '
      + 'ถ้ายังไม่อยู่ก็เพิ่มเข้าต้นไม้ แล้ว push เส้นที่ออกไปหาจุดนอกต้นไม้ พอ heap ว่างถ้า added < n แปลว่ากราฟไม่เชื่อมกัน (DISCONNECTED)',
    complexity: 'O(M log M)',
    Illustration: PrimIllustration,
    load: () => import('../algorithms/advanced/prim'),
  },
  {
    slug: 'prim-dense',
    name: 'Prim O(N^2) (dense graph)',
    nameTh: 'Prim แบบ O(N^2)',
    tags: [
      'prim', 'prim n^2', 'dense graph', 'complete graph', 'mst', 'minimum spanning tree', 'manhattan', 'key array',
      'กราฟหนาแน่น', 'กราฟสมบูรณ์', 'ต้นไม้ที่ถูกที่สุด', 'พริม', 'ระยะ manhattan',
    ],
    track: 'advanced',
    order: 112,
    lessonSlug: 'mst',
    summaryTh: 'Prim แบบไม่มี heap สำหรับกราฟสมบูรณ์: เก็บ key[v] ไว้ แล้วไล่หาจุดที่ key น้อยสุดทุกรอบ',
    howItWorksTh:
      'ถ้ากราฟเป็นกราฟสมบูรณ์ (เช่นจุดบนระนาบ ราคาเชื่อมคือระยะ Manhattan) จะมีเส้นเป็นล้านเส้น Kruskal ต้องสร้างและเรียงทั้งหมด '
      + 'Prim แบบนี้เลยไม่เก็บเส้นเลย เก็บแค่ key[v] = ราคาเส้นที่ถูกที่สุดจากต้นไม้ไป v ทุกรอบไล่หาจุดนอกต้นไม้ที่ key น้อยที่สุดด้วยลูปธรรมดา (O(N)) '
      + 'เอาเข้าต้นไม้ แล้วอัปเดต key ของทุกจุดที่เหลือด้วย cost(u, v) สด ๆ (O(N)) รอบละ O(N) ทั้งหมด O(N^2) โดยไม่ต้องใช้ heap',
    complexity: 'O(N^2)',
    Illustration: PrimDenseIllustration,
    load: () => import('../algorithms/advanced/primDense'),
  },
  {
    slug: 'matrix-exponentiation',
    name: 'Matrix exponentiation',
    nameTh: 'ยกกำลังเมทริกซ์',
    tags: [
      'matrix exponentiation', 'matrix power', 'binary exponentiation', 'fibonacci', 'linear recurrence', 'mod',
      'ยกกำลังเมทริกซ์', 'เมทริกซ์', 'ฟีโบนัชชี', 'recurrence เชิงเส้น', 'คูณเมทริกซ์', 'matPow',
    ],
    track: 'advanced',
    order: 410,
    lessonSlug: 'matrix-exponentiation',
    summaryTh: 'หา Fibonacci ตัวที่ไกลมาก ๆ โดยเปลี่ยนหนึ่งก้าวของ recurrence เป็นการคูณเมทริกซ์ แล้วยกกำลังแบบ binary exponentiation',
    howItWorksTh:
      'หนึ่งก้าวของ recurrence เขียนเป็นการคูณเมทริกซ์ M หนึ่งครั้ง เดิน N ก้าวก็คือ M^N และเพราะการคูณเมทริกซ์เปลี่ยนกลุ่มได้ '
      + 'เราจึงยกกำลังด้วย binary exponentiation เหมือนยกกำลังเลข: result เริ่มที่เมทริกซ์เอกลักษณ์ I และ a เริ่มที่ M '
      + 'ทุกรอบดูบิตขวาสุดของ e ถ้าเป็น 1 ก็คูณ result = result * a ไม่ว่าบิตจะเป็นอะไรก็ยกกำลังสอง a = a * a แล้วทิ้งบิตด้วย e >>= 1 '
      + 'ทุกช่อง mod 1000000007 หลังบวกทุกผลคูณจึงไม่ล้น long long ใช้การคูณเมทริกซ์แค่ราว 2 log N ครั้ง รวม O(k^3 log N)',
    complexity: 'O(k^3 log N)',
    Illustration: MatrixPowerIllustration,
    load: () => import('../algorithms/advanced/matrixPower'),
  },
];
