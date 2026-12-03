import {
  BfsGridIllustration,
  BinaryHeapIllustration,
  BinarySearchIllustration,
  DijkstraIllustration,
  KnapsackIllustration,
} from './illustrations';
import type { VisualizerEntry } from './types';

export const VISUALIZER_PATH = '/visualizer';
export const visualizerPath = (slug: string): string => `${VISUALIZER_PATH}/${encodeURIComponent(slug)}`;

/** Every visualization, in catalog order. Algorithm code loads only when its viewer opens. */
export const VISUALIZERS: VisualizerEntry[] = [
  {
    slug: 'binary-search',
    name: 'Binary search',
    nameTh: 'ไบนารีเสิร์ช',
    tags: ['binary search', 'ไบนารี', 'ตัดครึ่ง', 'lower_bound', 'upper_bound', 'firstAtLeast', 'firstGreater'],
    track: 'foundations',
    lessonSlug: 'binary-search-array',
    summaryTh: 'หาตำแหน่งในอาเรย์ที่เรียงแล้ว โดยตัดช่วงที่ยังไม่รู้ทิ้งทีละครึ่ง',
    howItWorksTh:
      'มองอาเรย์ที่เรียงแล้วเป็นแถบสองสี ตัวที่ a[i] < x เป็นสีแดงอยู่ซ้ายทั้งหมด ตัวที่ a[i] >= x เป็นสีเขียวอยู่ขวาทั้งหมด '
      + 'เราแค่ต้องหาจุดเปลี่ยนสี ใช้ช่วง half-open [lo, hi) แทนส่วนที่ยังไม่รู้ เริ่มที่ lo = 0, hi = n (ยังไม่รู้อะไรเลย) '
      + 'แล้วดูตัวกลาง mid ถ้า a[mid] < x แปลว่า mid เป็นสีแดง ให้ lo = mid + 1 ไม่อย่างนั้นให้ hi = mid '
      + 'ช่วงแคบลงครึ่งหนึ่งทุกรอบ พอ lo == hi ช่วงที่ไม่รู้ก็ว่าง lo คือดัชนีแรกที่ a[i] >= x พอดี (เหมือน std::lower_bound) '
      + 'ถ้าเปลี่ยน < เป็น <= ก็ได้ดัชนีแรกที่ a[i] > x (เหมือน std::upper_bound)',
    complexity: 'O(log n)',
    Illustration: BinarySearchIllustration,
    load: () => import('./algorithms/binarySearch'),
  },
  {
    slug: 'bfs-grid',
    name: 'BFS / flood fill',
    nameTh: 'บีเอฟเอส / ฟลัดฟิลล์',
    tags: ['bfs', 'flood fill', 'grid', 'ตาราง', 'queue', 'คิว', 'multi-source', 'shortest path'],
    track: 'intermediate',
    lessonSlug: 'flood-fill',
    summaryTh: 'หาระยะสั้นที่สุดจาก S ไปทุกช่องในตาราง โดยค่อย ๆ ลามออกไปทีละชั้น',
    howItWorksTh:
      'ตารางคือกราฟที่ทุกเส้นยาวเท่ากัน ช่องที่ติดกันคือเพื่อนบ้านกัน (4 ทิศ หรือ 8 ทิศถ้านับแนวทแยง) '
      + 'BFS ใส่ช่อง S ลงคิวด้วย dist = 0 แล้วเอาหัวคิวออกมาทีละช่อง ดูเพื่อนบ้านของมัน ช่องไหนไม่ใช่กำแพงและยังไม่เคยไปถึง '
      + '(dist ยังเป็น -1) ก็ตั้ง dist = dist ของช่องปัจจุบัน + 1 แล้วใส่ลงท้ายคิว คิวเป็น FIFO จึงเดินครบทุกช่องที่ห่าง 1 ก้าวก่อน '
      + 'แล้วค่อยไปช่องที่ห่าง 2 ก้าว ไล่ไปเรื่อย ๆ ทำให้ dist ที่ได้เป็นจำนวนก้าวน้อยที่สุดเสมอ '
      + 'ถ้ามี S หลายช่อง ก็ใส่ทุกช่องลงคิวตั้งแต่แรกด้วยระยะ 0 (multi-source BFS) แล้ว BFS รอบเดียว',
    complexity: 'O(R·C)',
    Illustration: BfsGridIllustration,
    load: () => import('./algorithms/bfsGrid'),
  },
  {
    slug: 'knapsack',
    name: '0/1 knapsack',
    nameTh: 'เป้ 0/1',
    tags: ['dp', 'knapsack', 'ไดนามิก', 'เป้', 'dynamic programming', '0/1', 'trace-back'],
    track: 'intermediate',
    lessonSlug: 'dp-grids-knapsack',
    summaryTh: 'เลือกของแต่ละชิ้นแค่ครั้งเดียวให้ได้ค่ามากสุดโดยน้ำหนักไม่เกินกระเป๋า แล้วย้อนรอยหาว่าเลือกชิ้นไหน',
    howItWorksTh:
      'ของ n ชิ้น ชิ้นที่ i หนัก w และมีค่า v กระเป๋ารับได้ไม่เกิน W ใช้ตาราง dp[i][c] = ค่ามากสุดเมื่อพิจารณาของ i ชิ้นแรก '
      + 'โดยน้ำหนักรวมไม่เกิน c แถว 0 เป็น 0 ทุกช่อง (ไม่มีของก็ไม่มีค่า) แต่ละช่องมีสองทาง คือไม่เอาชิ้น i ได้ dp[i-1][c] '
      + 'หรือเอา (ถ้า w <= c) ได้ dp[i-1][c-w] + v แล้วเลือกค่าที่มากกว่า เติมทีละแถวจนถึง dp[n][W] ซึ่งเป็นคำตอบ '
      + 'จากนั้นย้อนรอยจากช่อง (n, W) ถ้า dp[i][c] ไม่เท่ากับ dp[i-1][c] แปลว่าชิ้น i ถูกเลือก ให้ลด c ลง w แล้วขึ้นแถวบน '
      + 'ถ้าเท่ากันก็ขึ้นแถวบนเฉย ๆ ตารางมี (n + 1)(W + 1) ช่อง ช่องละ O(1)',
    complexity: 'O(n·W)',
    Illustration: KnapsackIllustration,
    load: () => import('./algorithms/knapsack'),
  },
  {
    slug: 'dijkstra',
    name: "Dijkstra's shortest path",
    nameTh: 'ไดค์สตรา',
    tags: ['shortest path', 'dijkstra', 'กราฟ', 'ระยะทาง'],
    track: 'intermediate',
    lessonSlug: 'shortest-paths',
    summaryTh: 'หาระยะสั้นที่สุดจากจุดเริ่มไปทุกจุดในกราฟที่เส้นมีน้ำหนัก โดยหยิบจุดที่ระยะน้อยสุดจาก heap มา relax เส้นออกไปทีละจุด',
    howItWorksTh:
      'เก็บ dist ของทุกจุดเป็น ∞ ยกเว้นจุดเริ่มที่เป็น 0 แล้วใส่ (ระยะ, จุด) ลง heap pq ที่ตัวน้อยสุดอยู่บนสุด '
      + 'วนหยิบตัวบนสุด (d, u) ออกมา ถ้า d มากกว่า dist[u] แปลว่าเป็นของหมดอายุ (เคยเจอทางที่สั้นกว่าแล้ว) ให้ข้ามไป '
      + 'ถ้าไม่ใช่ ก็ล็อก dist[u] ได้เลย ไล่ดูทุกเส้น u -> v น้ำหนัก w ถ้า dist[u] + w < dist[v] ให้ relax '
      + 'คือตั้ง dist[v] ใหม่ จดว่ามาจาก u ใน parent[v] แล้วใส่ (dist[v], v) ลง heap ทำจน heap ว่าง '
      + 'ทุกจุดที่ไปถึงได้จะมี dist เป็นระยะสั้นที่สุด ส่วนจุดที่ไปไม่ถึงยังเป็น ∞ วิธีนี้ใช้ไม่ได้ถ้ามีเส้นน้ำหนักติดลบ',
    complexity: 'O((n + m) log m)',
    Illustration: DijkstraIllustration,
    load: () => import('./algorithms/dijkstra'),
  },
  {
    slug: 'binary-heap',
    name: 'Binary heap (priority queue)',
    nameTh: 'ฮีปทวิภาค (priority queue)',
    tags: ['heap', 'priority queue', 'pq', 'ฮีป', 'fixUp', 'fixDown', 'mLess', 'CP::priority_queue'],
    track: 'data-structures',
    lessonSlug: 'binary-heap',
    summaryTh: 'ต้นไม้ทวิภาคที่ซ่อนอยู่ในอาเรย์ ตัวที่สำคัญที่สุดอยู่ที่ราก push ให้ค่าใหม่ลอยขึ้น pop ให้ตัวท้ายจมลง',
    howItWorksTh:
      'CP::priority_queue เก็บข้อมูลในอาเรย์ mData แต่มองเป็นต้นไม้ทวิภาคที่เต็มทุกชั้น ปุ่มที่ดัชนี i มีลูกซ้ายที่ 2i + 1 ลูกขวาที่ 2i + 2 และพ่อที่ (i - 1) / 2 '
      + 'กติกาของฮีปมีข้อเดียวคือทุกปุ่มต้องสำคัญไม่น้อยกว่าลูกของมัน ตัวที่สำคัญที่สุดจึงอยู่ที่ราก และทุกการเทียบผ่าน mLess(a, b) '
      + 'ซึ่งจริงเมื่อ a สำคัญน้อยกว่า b (std::less ได้ max-heap, std::greater ได้ min-heap) '
      + 'push ใส่ค่าใหม่ไว้ท้ายอาเรย์ แล้ว fixUp ให้มันลอยขึ้น โดยเก็บค่านั้นไว้ใน tmp ดึงพ่อที่สำคัญน้อยกว่าลงมาทีละชั้น แล้ววาง tmp ลงช่องว่างครั้งเดียวตอนท้าย '
      + 'pop ย้ายตัวท้ายมาที่รากแล้วลด mSize จากนั้น fixDown ให้มันจมลง โดยดึงลูกที่สำคัญกว่าขึ้นมาทีละชั้นจนกว่าลูกจะสำคัญน้อยกว่า tmp หรือเป็นใบ '
      + 'ความสูงของต้นไม้คือ log2 n ทั้ง push และ pop จึงใช้ O(log n)',
    complexity: 'O(log n)',
    Illustration: BinaryHeapIllustration,
    load: () => import('./algorithms/binaryHeap'),
  },
];

export function findVisualizer(slug: string): VisualizerEntry | undefined {
  return VISUALIZERS.find((entry) => entry.slug === slug);
}

/** Case-insensitive substring match over name, Thai name, tags and slug; an empty query keeps everything. */
export function searchVisualizers(query: string): VisualizerEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return VISUALIZERS;
  return VISUALIZERS.filter((entry) =>
    [entry.name, entry.nameTh, entry.slug, ...entry.tags].some((field) => field.toLowerCase().includes(q)));
}
