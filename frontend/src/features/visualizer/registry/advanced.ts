import { KruskalIllustration } from '../illustrations/advanced';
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
];
