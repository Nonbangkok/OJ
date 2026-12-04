import { GraphBfsIllustration, GraphDfsIllustration } from '../illustrations/graphs';
import type { VisualizerEntry } from '../types';

/**
 * Wave W3 graphs (Intermediate): BFS and DFS on a graph (graphs-bfs-dfs), Bellman-Ford and Floyd-Warshall (shortest-paths), tree DFS (tree-basics), LCA by binary lifting (lca).
 * Only this wave edits this file; illustrations go in ../illustrations/graphs.tsx.
 * How to add an entry: ../ADDING_AN_ALGORITHM.md.
 */
export const entries: VisualizerEntry[] = [
  {
    slug: 'graph-dfs',
    name: 'DFS on a graph (recursive)',
    nameTh: 'ดีเอฟเอสบนกราฟ (recursive)',
    tags: ['dfs', 'depth-first search', 'recursion', 'recursive', 'graph', 'กราฟ', 'seen', 'connected component', 'stack', 'เดินลึก', 'backtracking'],
    track: 'intermediate',
    order: 510,
    lessonSlug: 'graphs-bfs-dfs',
    summaryTh: 'นับจุดที่ไปถึงได้จากจุดเริ่ม โดยเจอทางไหนก็ลุยลึกไปทางนั้นก่อน แล้วค่อยถอยกลับ',
    howItWorksTh:
      'DFS คือ "เจอทางไหนลุยไปทางนั้นจนสุด แล้วค่อยถอยกลับมาลองทางอื่น" สิ่งเดียวที่ต้องจำคือ seen[v] ว่าจุดไหนไปมาแล้ว จะได้ไม่วนไม่รู้จบ '
      + 'dfs(u) ตั้ง seen[u] = 1 แล้วไล่เพื่อนบ้าน v ของ u ตัวไหนที่ยังไม่เคยไปก็เรียก dfs(v) ทันที ได้ค่ากลับมาเท่าไรก็บวกเข้า count '
      + 'ระหว่างที่ dfs(v) ยังทำงาน dfs(u) จะค้างรอใน stack ของ recursion (ดูที่ call stack) พอไล่ครบก็ return count แล้วถอยกลับขึ้นไป '
      + 'ทุกจุดถูกเข้าครั้งเดียวและมองทุกเส้นสองครั้ง รวมเป็น O(N + M) แต่ถ้ากราฟเป็นเส้นยาวหลายหมื่นจุด recursion ลึกจน stack ล้นได้ (ดู DFS แบบ stack ของเราเอง)',
    complexity: 'O(N + M)',
    Illustration: GraphDfsIllustration,
    load: () => import('../algorithms/graphs/graphDfs'),
  },
  {
    slug: 'graph-bfs',
    name: 'BFS on a graph',
    nameTh: 'บีเอฟเอสบนกราฟ',
    tags: ['bfs', 'breadth-first search', 'graph', 'กราฟ', 'queue', 'คิว', 'shortest path', 'ระยะทาง', 'adjacency list', 'dist'],
    track: 'intermediate',
    order: 512,
    lessonSlug: 'graphs-bfs-dfs',
    summaryTh: 'หาจำนวนเส้นที่น้อยที่สุดจากจุดเริ่มไปทุกจุด โดยเดินกระจายออกเป็นชั้น ๆ ด้วย queue',
    howItWorksTh:
      'BFS เดินเป็นชั้น ๆ เหมือนคลื่นน้ำ ชั้นที่ 0 คือจุดเริ่ม ชั้นที่ 1 คือเพื่อนบ้านของจุดเริ่ม ชั้นที่ 2 คือเพื่อนบ้านของชั้น 1 ที่ยังไม่เคยเจอ '
      + 'เครื่องมือคือ queue (เข้าก่อนออกก่อน) ตั้ง dist[s] = 0 แล้วใส่ s ลง queue จากนั้นหยิบหัว queue ออกมาทีละจุด ดูเพื่อนบ้านทุกตัว '
      + 'ตัวไหนที่ dist ยังเป็น -1 แปลว่าเจอครั้งแรก ให้ตั้ง dist[v] = dist[u] + 1 แล้วใส่ท้าย queue ทุกจุดของชั้น d ออกจาก queue ก่อนทุกจุดของชั้น d + 1 เสมอ '
      + 'ครั้งแรกที่เจอจุดไหนจึงเป็นทางที่ใช้เส้นน้อยที่สุดแล้ว (กราฟที่ไม่มีน้ำหนัก) ส่วนจุดที่ dist ยังเป็น -1 ตอนจบคือไปไม่ถึง '
      + 'ทุกจุดถูกหยิบครั้งเดียวและไล่เพื่อนบ้านครั้งเดียว รวมเป็น O(N + M)',
    complexity: 'O(N + M)',
    Illustration: GraphBfsIllustration,
    load: () => import('../algorithms/graphs/graphBfs'),
  },
];
