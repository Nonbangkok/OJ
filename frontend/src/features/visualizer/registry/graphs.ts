import {
  BellmanFordIllustration,
  FloydWarshallIllustration,
  GraphBfsIllustration,
  GraphBipartiteIllustration,
  GraphDfsIllustration,
  GraphDfsStackIllustration,
  LcaIllustration,
  StateDijkstraIllustration,
  TreeDfsIllustration,
  TreeDiameterIllustration,
  TreeDpIllustration,
  ZeroOneBfsIllustration,
} from '../illustrations/graphs';
import type { VisualizerEntry } from '../types';

/**
 * Wave W3 graphs (Intermediate): BFS and DFS on a graph (graphs-bfs-dfs), Bellman-Ford and Floyd-Warshall (shortest-paths), tree DFS (tree-basics), LCA by binary lifting (lca).
 * Only this wave edits this file; illustrations go in ../illustrations/graphs.tsx.
 * How to add an entry: ../ADDING_AN_ALGORITHM.md.
 */
export const entries: VisualizerEntry[] = [
  {
    slug: 'lca-binary-lifting',
    name: 'LCA by binary lifting',
    nameTh: 'LCA ด้วย binary lifting',
    tags: ['lca', 'lowest common ancestor', 'binary lifting', 'บรรพบุรุษร่วม', 'tree', 'ต้นไม้', 'up table', 'ตารางกระโดด', 'ancestor', 'depth', 'ระยะทางบนต้นไม้'],
    track: 'intermediate',
    order: 720,
    lessonSlug: 'lca',
    summaryTh: 'หา lowest common ancestor ของสองจุดใน O(log N) ต่อคำถาม ด้วยตาราง up[k][v] ที่เก็บบรรพบุรุษชั้นที่ 2^k',
    howItWorksTh:
      'เก็บ up[k][v] = บรรพบุรุษชั้นที่ 2^k ของ v (ทะลุรากแล้วติดอยู่ที่ราก) แถว 0 คือ parent ส่วนแถวถัดไปได้จาก up[k][v] = up[k-1][ up[k-1][v] ] เพราะกระโดด 2^k ชั้นคือกระโดด 2^(k-1) ชั้นสองครั้ง '
      + 'ตอบ LCA สองขั้น: (1) ทำให้ลึกเท่ากัน ให้ u เป็นตัวที่ลึกกว่า แล้วไล่บิตของ diff = depth_[u] - depth_[v] บิตไหนเป็น 1 ก็กระโดด u = up[k][u] ถ้าได้ u == v แปลว่า v เป็นบรรพบุรุษของ u ตอบ v เลย '
      + '(2) ยกทั้งคู่ ไล่ k จากใหญ่ไปเล็ก ถ้า up[k][u] != up[k][v] (กระโดดแล้วยังไม่เจอกัน) ให้กระโดดทั้งคู่ ถ้าเท่ากันแปลว่ากระโดดไกลไป อย่ากระโดด จบลูปแล้ว u กับ v จะเป็นลูกของ LCA คนละกิ่งพอดี ตอบ up[0][u] '
      + 'ระยะทางระหว่างสองจุดคือ depth_[u] + depth_[v] - 2 * depth_[lca] สร้างตารางใน O(N log N) แล้วตอบแต่ละคำถามใน O(log N)',
    complexity: 'O(N log N + Q log N)',
    Illustration: LcaIllustration,
    load: () => import('../algorithms/graphs/lcaBinaryLifting'),
  },
  {
    slug: 'tree-dfs',
    name: 'Rooting a tree (parent, depth, subtree size)',
    nameTh: 'ตั้งรากต้นไม้ (parent, depth, ขนาดซับทรี)',
    tags: ['tree', 'ต้นไม้', 'dfs', 'root', 'ราก', 'parent', 'depth', 'subtree', 'ซับทรี', 'sz', 'subtree size', 'stack', 'iterative'],
    track: 'intermediate',
    order: 710,
    lessonSlug: 'tree-basics',
    summaryTh: 'ตั้งรากที่จุด 1 แล้วหา parent, depth และขนาดซับทรีของทุกจุด โดยไม่ใช้ recursion',
    howItWorksTh:
      'ขั้นที่ 1 ใช้ vector st เป็น stack: หยิบจุด u ออกมา จดลง order แล้วดันลูกของ u (เพื่อนบ้านที่ไม่ใช่ parent) ลง stack พร้อมตั้ง parent[v] = u และ depth[v] = depth[u] + 1 '
      + 'ต้นไม้ไม่มีวง จึงไม่ต้องมี seen แค่ห้ามเดินย้อนกลับไปหา parent จุดหนึ่งจะลง stack ได้ก็ต่อเมื่อหยิบ parent ของมันออกไปแล้ว ใน order parent จึงมาก่อนลูกเสมอ '
      + 'ขั้นที่ 2 ตั้ง sz ทุกจุดเป็น 1 แล้วเดิน order จากท้ายมาหัว: sz[parent[v]] += sz[v] ลูกทุกตัวคิดเสร็จก่อนพ่อ ซึ่งเป็นสิ่งที่ recursion ทำให้ตอนขากลับ '
      + 'ทั้งหมดเป็น O(N) และเส้นตรงยาวหลายแสนจุดก็ไม่ทำให้ stack ของระบบล้น',
    complexity: 'O(N)',
    Illustration: TreeDfsIllustration,
    load: () => import('../algorithms/graphs/treeDfs'),
  },
  {
    slug: 'floyd-warshall',
    name: 'Floyd-Warshall',
    nameTh: 'ฟลอยด์–วอร์แชลล์',
    tags: ['floyd-warshall', 'floyd warshall', 'all pairs', 'ทุกคู่', 'shortest path', 'เส้นทางสั้นที่สุด', 'dp', 'matrix', 'ตาราง', 'graph', 'กราฟ', 'จุดกลางทาง'],
    track: 'intermediate',
    order: 612,
    lessonSlug: 'shortest-paths',
    summaryTh: 'หาระยะสั้นที่สุดของทุกคู่จุดในกราฟเล็ก ๆ ด้วยตาราง d ที่ค่อย ๆ ยอมให้ใช้จุดกลางทางเพิ่มทีละจุด',
    howItWorksTh:
      'ให้ d[i][j] คือระยะที่สั้นที่สุดจาก i ไป j ที่ใช้จุดกลางทางได้แค่จุด 1..k ตอนเริ่ม (k = 0) ใช้ได้แค่เส้นตรง พอยอมให้ใช้จุด k เพิ่ม '
      + 'ทางที่ดีที่สุดมีสองแบบ คือไม่ผ่าน k (ค่าเดิม) หรือผ่าน k (ไป i -> k แล้ว k -> j) จึงได้ d[i][j] = min(d[i][j], d[i][k] + d[k][j]) '
      + 'ในตารางคือแถว k กับคอลัมน์ k ถูกอ่านทุกช่องของรอบนั้น k ต้องอยู่ลูปนอกสุด (จำง่าย ๆ ว่า k-i-j) ไม่งั้นค่าที่ใช้ยังไม่พร้อมแล้วได้คำตอบผิดแบบเงียบ ๆ '
      + 'INF ตั้งเป็น LLONG_MAX / 4 เพื่อให้บวกกันสองตัวแล้วไม่ล้น ความซับซ้อน O(N^3) เวลาและ O(N^2) หน่วยความจำ จึงเหมาะกับ N ไม่เกินราว 250',
    complexity: 'O(N^3)',
    Illustration: FloydWarshallIllustration,
    load: () => import('../algorithms/graphs/floydWarshall'),
  },
  {
    slug: 'bellman-ford',
    name: 'Bellman-Ford',
    nameTh: 'เบลล์แมน–ฟอร์ด',
    tags: ['bellman-ford', 'bellman ford', 'shortest path', 'เส้นทางสั้นที่สุด', 'negative edge', 'น้ำหนักติดลบ', 'negative cycle', 'วงจรลบ', 'relax', 'dist', 'graph', 'กราฟ'],
    track: 'intermediate',
    order: 611,
    lessonSlug: 'shortest-paths',
    summaryTh: 'หาระยะสั้นที่สุดจากจุด 1 เมื่อมีเส้นน้ำหนักติดลบ และจับวงจรลบได้ด้วยการ relax ทุกเส้นวนไปเรื่อย ๆ',
    howItWorksTh:
      'เมื่อมีเส้นน้ำหนักติดลบ เหตุผลของ Dijkstra พัง Bellman–Ford เลยทำสิ่งที่ง่ายกว่ามาก คือ relax ทุกเส้นใน edges วนเป็นรอบ ๆ '
      + 'relax เส้น u -> v น้ำหนัก w คือถ้า dist[u] + w < dist[v] ก็ตั้ง dist[v] = dist[u] + w (และต้องเช็ก dist[u] != INF ก่อน ไม่งั้น INF + ค่าติดลบจะดูเหมือนไปถึงได้) '
      + 'หลังรอบที่ i dist[v] จะดีอย่างน้อยเท่าทางที่ดีที่สุดที่ใช้ไม่เกิน i เส้น และทางที่สั้นที่สุดที่ไม่วนซ้ำใช้ไม่เกิน N - 1 เส้น จึงทำ N - 1 รอบก็พอ '
      + 'ถ้ารอบไหนไม่มีอะไรเปลี่ยน (changed = false) ก็ break ก่อนเวลา ส่วนรอบที่ N เอาไว้จับวงจรลบ: ถ้ารอบนี้ยังลดได้อีกแปลว่ามีวงจรลบที่ไปถึงได้จากจุดเริ่ม '
      + 'ความซับซ้อน O(NM) ช้ากว่า Dijkstra มาก จึงเก็บไว้ใช้เมื่อมีน้ำหนักติดลบหรือต้องจับวงจรลบ',
    complexity: 'O(NM)',
    Illustration: BellmanFordIllustration,
    load: () => import('../algorithms/graphs/bellmanFord'),
  },
  {
    slug: 'graph-dfs-stack',
    name: 'DFS with our own stack',
    nameTh: 'ดีเอฟเอสด้วย stack ของเราเอง',
    tags: ['dfs', 'iterative', 'stack', 'สแต็ก', 'graph', 'กราฟ', 'seen', 'count', 'ไม่ใช้ recursion', 'stack overflow'],
    track: 'intermediate',
    order: 511,
    lessonSlug: 'graphs-bfs-dfs',
    summaryTh: 'เดินลึกแบบเดียวกับ DFS แต่ถือ stack เอง กราฟจะเป็นเส้นยาวแค่ไหน stack ของระบบก็ไม่ล้น',
    howItWorksTh:
      'recursion ลึกเท่าความลึกของกราฟ และ stack ของระบบมีแค่ 8 MB เส้นตรงยาวราวแสนจุดก็ทำให้ Runtime Error ได้ จึงเปลี่ยนมาใช้ vector st เป็น stack ที่อยู่บน heap '
      + 'เริ่มจากใส่ s ลง st แล้ว mark seen[s] = 1 ตั้งแต่ตอนใส่ (แต่ละจุดจะเข้า stack แค่ครั้งเดียว) จากนั้นวนหยิบตัวบนสุด u ออกมา นับ count++ แล้วไล่เพื่อนบ้าน '
      + 'ตัวไหนยังไม่ seen ก็ mark แล้วดันลง st ลำดับที่เดินไม่ตรงกับแบบ recursive เป๊ะ ๆ แต่ชุดของจุดที่ไปถึงเหมือนกันทุกประการ ซึ่งพอสำหรับนับ component หรือเช็กว่าไปถึงกันไหม '
      + 'ทุกจุดเข้าและออก stack ครั้งเดียว รวม O(N + M)',
    complexity: 'O(N + M)',
    Illustration: GraphDfsStackIllustration,
    load: () => import('../algorithms/graphs/graphDfsStack'),
  },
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
  {
    slug: 'graph-bipartite',
    name: 'Bipartite check (2-colouring)',
    nameTh: 'เช็ก bipartite ด้วยการระบายสองสี',
    tags: ['bipartite','2-coloring','two colouring','ระบายสี','สองฝั่ง','odd cycle','วงคี่','bfs','graph','กราฟ','color'],
    track: 'intermediate',
    order: 513,
    lessonSlug: 'graphs-bfs-dfs',
    summaryTh: 'เช็กว่ากราฟแบ่งเป็นสองฝั่งได้ไหม โดยระบายสีจุดยอดด้วยสองสีให้ทุกเส้นเชื่อมจุดต่างสีกัน',
    howItWorksTh:
      'กราฟ bipartite คือกราฟที่ระบายสีจุดยอดด้วยสองสีได้ โดยทุกเส้นเชื่อมจุดต่างสีกันเสมอ ใช้ BFS ระบายตรง ๆ: จุดเริ่มของแต่ละก้อนเป็นสี 0 เพื่อนบ้านที่ยังไม่ระบาย (color = -1) ต้องเป็นสีตรงข้าม color[v] = 1 - color[u] แล้วใส่ลง queue ถ้าเจอเพื่อนบ้านที่ระบายไปแล้วและสีเดียวกับ u แปลว่าสองฝั่งของเส้นนั้นสีเดียวกัน ตั้ง ok = false แบ่งไม่ได้ ทำแบบนี้กับทุก component เพราะแต่ละก้อนระบายแยกกันได้อิสระ ความจริงที่น่าจำคือกราฟเป็น bipartite ก็ต่อเมื่อไม่มีวงที่ยาวเป็นจำนวนคี่ (วงคู่ระบายสลับกันได้พอดี วงคี่จะวนกลับมาชนสีตัวเอง) ใช้เวลา O(N + M)',
    complexity: 'O(N + M)',
    Illustration: GraphBipartiteIllustration,
    load: () => import('../algorithms/graphs/graphBipartite'),
  },
  {
    slug: 'zero-one-bfs',
    name: '0-1 BFS (breaking walls)',
    nameTh: '0-1 BFS (ทุบกำแพง)',
    tags: ['0-1 bfs','zero one bfs','deque','เดค','grid','ตาราง','ทุบกำแพง','push_front','shortest path','เส้นทางสั้นที่สุด'],
    track: 'intermediate',
    order: 613,
    lessonSlug: 'shortest-paths',
    summaryTh: 'หาจำนวนครั้งที่ต้องทุบกำแพงน้อยที่สุดบนตาราง ด้วย deque แทน heap เมื่อน้ำหนักมีแค่ 0 กับ 1',
    howItWorksTh:
      'ถ้าน้ำหนักมีแค่ 0 กับ 1 ไม่ต้องใช้ heap ใช้ deque แทน: เส้นน้ำหนัก 0 ไม่ทำให้ไกลขึ้น จุดใหม่เลย push_front (ทำต่อทันที) ส่วนเส้นน้ำหนัก 1 ให้ push_back เหมือน BFS ธรรมดา deque จะเรียงตามระยะเองโดยไม่ต้อง sort ในตัวอย่างนี้ช่อง # คือกำแพง เดินในช่องว่างฟรี (w = 0) แต่เดินเข้าช่องกำแพงต้องทุบ 1 ครั้ง (w = 1) แล้วหาจากมุมซ้ายบนไปมุมขวาล่างโดยทุบน้อยที่สุด ช่องหนึ่งอาจถูกหยิบมากกว่าหนึ่งครั้งถ้า dist ของมันดีขึ้นทีหลัง งานรวม O(N + M)',
    complexity: 'O(N + M)',
    Illustration: ZeroOneBfsIllustration,
    load: () => import('../algorithms/graphs/zeroOneBfs'),
  },
  {
    slug: 'state-graph-dijkstra',
    name: 'Dijkstra on a state graph',
    nameTh: 'Dijkstra บนกราฟของสถานะ',
    tags: ['state graph','กราฟของสถานะ','dijkstra','priority_queue','shortest path','เส้นทางสั้นที่สุด','ร้านของฝาก','souvenir shop','tuple','expanded graph','ขยายจุด'],
    track: 'intermediate',
    order: 614,
    lessonSlug: 'shortest-paths',
    summaryTh: 'หาทางสั้นที่สุดที่ต้องแวะร้านก่อน โดยขยายแต่ละเมืองเป็นสองสถานะ (ผ่านร้านแล้วหรือยัง) แล้วรัน Dijkstra',
    howItWorksTh:
      'โจทย์ที่มีเงื่อนไขพิเศษ เช่น ต้องแวะร้านก่อนถึงปลายทาง ทำให้ดูไม่เหมือน shortest path ตรง ๆ ท่าที่ใช้คือขยายจุดของกราฟ: ให้จุดใหม่เป็น (เมือง, b) โดย b = 1 ถ้าผ่านร้านมาแล้ว กราฟใหม่มี 2N จุด แล้ว Dijkstra บนกราฟใหม่ได้เลย สถานะที่ใส่ใน pq คือ (ระยะ, เมือง, b) เวลาเดินไปเมือง v สถานะใหม่คือ nb = b | shop[v] (เข้าเมืองที่มีร้านแล้ว b กลายเป็น 1) แล้ว relax dist[v][nb] ตามปกติ คำตอบคือ dist[N][1] ไม่ใช่ dist[N][0] เพราะต้องผ่านร้านมาแล้ว ถ้าข้อมูลที่จำมีไม่กี่ค่า กราฟใหม่ก็ยังเร็วพอ ๆ กับ Dijkstra ปกติ',
    complexity: 'O((N + M) log M)',
    Illustration: StateDijkstraIllustration,
    load: () => import('../algorithms/graphs/stateDijkstra'),
  },
  {
    slug: 'tree-diameter',
    name: 'Tree diameter (two BFS)',
    nameTh: 'เส้นผ่านศูนย์กลางต้นไม้ (BFS สองรอบ)',
    tags: ['diameter','เส้นผ่านศูนย์กลาง','tree','ต้นไม้','bfs','farthest','longest path','ทางที่ยาวที่สุด'],
    track: 'intermediate',
    order: 711,
    lessonSlug: 'tree-basics',
    summaryTh: 'หาระยะที่ไกลที่สุดระหว่างสองจุดในต้นไม้ ด้วย BFS สองรอบ',
    howItWorksTh:
      'เส้นผ่านศูนย์กลาง (diameter) ของต้นไม้คือระยะที่มากที่สุดระหว่างสองจุด วิธีตรง ๆ คือ BFS จากทุกจุด ได้ O(N^2) แต่ต้นไม้มีท่าลัด: เริ่มจากจุดไหนก็ได้ (เช่น 1) หาจุดที่ไกลที่สุด เรียกว่า a จาก a หาจุดที่ไกลที่สุด เรียกว่า b ระยะจาก a ถึง b คือ diameter ฟังก์ชัน farthest(s, dist) ทำ BFS จาก s แล้วคืนจุดที่ไกลที่สุด จุด a ที่ไกลจากจุดไหนก็ได้ที่สุดจะเป็นปลายของ diameter สักเส้นเสมอ ทั้งหมดคือ BFS สองรอบ O(N)',
    complexity: 'O(N)',
    Illustration: TreeDiameterIllustration,
    load: () => import('../algorithms/graphs/treeDiameter'),
  },
  {
    slug: 'tree-dp-guards',
    name: 'Tree DP (in / out guards)',
    nameTh: 'Tree DP (ยามในซับทรี in/out)',
    tags: ['tree dp','dp บนต้นไม้','ต้นไม้','vertex cover','guard','ยาม','in out','subtree','ซับทรี','minimum guards'],
    track: 'intermediate',
    order: 712,
    lessonSlug: 'tree-basics',
    summaryTh: 'หายามน้อยที่สุดที่คุมทุกถนนในต้นไม้ โดยให้ลูกตอบก่อนแล้วพ่อค่อยรวม ด้วยสองสถานะ in และ out',
    howItWorksTh:
      'Tree DP คือให้ลูกตอบก่อน แล้วพ่อค่อยรวม ที่แต่ละจุด v เก็บสองค่า: in[v] = ยามน้อยสุดในซับทรีของ v เมื่อ v มียาม และ out[v] = ยามน้อยสุดเมื่อ v ไม่มียาม (ลูกทุกคนจึงต้องมียาม) ตั้งรากด้วย stack ของเราเองได้ order ที่ parent มาก่อนลูก แล้วเดิน order จากท้าย ลูก v ส่งค่าขึ้นไปให้พ่อ p: in[p] += min(in[v], out[v]) (p มียาม ถนน p-v ปลอดภัยแล้ว v จะมีหรือไม่มีก็ได้) และ out[p] += in[v] (p ไม่มียาม v ต้องมี) คำตอบคือ min(in[1], out[1]) ทั้งหมด O(N)',
    complexity: 'O(N)',
    Illustration: TreeDpIllustration,
    load: () => import('../algorithms/graphs/treeDp'),
  },
];
