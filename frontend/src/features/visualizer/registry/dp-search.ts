import { FibMemoIllustration, MinCostStonesIllustration, LisIllustration, CoinChangeIllustration, WorkdaysIllustration, WaterJugIllustration, MeetMiddleIllustration, MaxSubarrayIllustration } from '../illustrations/dp-search';
import type { VisualizerEntry } from '../types';

/**
 * Wave W9 dp-search (Intermediate): the remaining dp-basics programs, the state-space-search programs
 * beyond backtracking (water-jug BFS, meet in the middle) and divide-and-conquer's maximum subarray.
 * Only this wave edits this file; illustrations go in ../illustrations/dp-search.tsx.
 * How to add an entry: ../ADDING_AN_ALGORITHM.md.
 */
export const entries: VisualizerEntry[] = [
  {
    slug: 'fib-memo',
    name: 'Fibonacci with memoisation',
    nameTh: 'ฟีโบนัชชีแบบ memoisation',
    tags: ['fibonacci', 'fib', 'memo', 'memoisation', 'memoization', 'recursion', 'dp', 'dynamic programming', 'top-down', 'ฟีโบนัชชี', 'ตารางจำค่า', 'ปัญหาย่อยซ้ำ'],
    track: 'intermediate',
    order: 411,
    lessonSlug: 'dp-basics',
    summaryTh: 'recursion ของ Fibonacci ที่จดคำตอบไว้ในสมุด memo ครั้งที่สองเจอปัญหาเดิมก็หยิบมาใช้เลย',
    howItWorksTh:
      'fib แบบตรงตามนิยามเรียกซ้ำปัญหาย่อยตัวเดิมเป็นพัน ๆ ครั้ง ต้นไม้การเรียกเลยโตแบบ exponential '
      + 'Memoisation เพิ่มอาเรย์ memo ที่ทุกช่องเป็น -1 (ยังไม่เคยคิด) ก่อนคำนวณ fib(n) ให้ดู memo[n] ก่อน ถ้าไม่ใช่ -1 ก็คืนค่านั้นเลย '
      + 'ในภาพโหนดเส้นประคือ memo hit ที่ถูกตัดกิ่งทิ้ง ถ้ายังเป็น -1 ก็เรียก fib(n - 1) กับ fib(n - 2) แล้วจดผลรวมลง memo[n] ก่อนคืนค่า '
      + 'แต่ละ n ถูกคิดจริงครั้งเดียว เหลือปัญหาย่อยที่ต่างกันแค่ n + 1 ตัว เวลารวมจึงเป็น O(n)',
    complexity: 'O(n)',
    Illustration: FibMemoIllustration,
    load: () => import('../algorithms/dp-search/fibMemo'),
  },
  {
    slug: 'min-cost-stones',
    name: 'Min-cost stones',
    nameTh: 'หินเหยียบค่าน้อยที่สุด',
    tags: ['min cost', 'stones', 'frog', 'dp', 'dynamic programming', 'tabulation', 'min', 'หิน', 'กบ', 'ค่าใช้จ่ายน้อยที่สุด', 'ก้าวสุดท้าย'],
    track: 'intermediate',
    order: 413,
    lessonSlug: 'dp-basics',
    summaryTh: 'dp ค่าน้อยที่สุดบนแถวหิน: ก้าวสุดท้ายมาจากก้อนก่อนหน้าหนึ่งหรือสองก้อน เลือกทางที่ถูกกว่า',
    howItWorksTh:
      'โครงเดียวกับขึ้นบันได แต่เปลี่ยนจากการบวกจำนวนวิธีเป็น min dp[i] คือค่าใช้จ่ายน้อยที่สุดที่จะไปยืนบนก้อน i รวมค่าเหยียบก้อน i '
      + 'ถามว่า "ก้าวสุดท้ายมาจากไหน" มาจากก้อน i - 1 หรือก้อน i - 2 เลยเลือกทางที่ถูกกว่า dp[i] = c[i] + min(dp[i-1], dp[i-2]) '
      + 'ในภาพช่องสีม่วงคือสองช่องที่ถูกอ่าน ช่องสีน้ำเงินคือช่องที่กำลังเติม base case คือ dp[0] = c[0] กับ dp[1] = c[0] + c[1] '
      + 'เติมจาก i = 2 ไปถึง n - 1 คำตอบคือ dp[n - 1] ใช้เวลา O(n)',
    complexity: 'O(n)',
    Illustration: MinCostStonesIllustration,
    load: () => import('../algorithms/dp-search/minCostStones'),
  },
  {
    slug: 'lis-quadratic',
    name: 'Longest increasing subsequence O(n²)',
    nameTh: 'LIS แบบ O(n²)',
    tags: ['lis', 'longest increasing subsequence', 'subsequence', 'dp', 'dynamic programming', 'n^2', 'ลำดับย่อยเพิ่มขึ้นยาวที่สุด', 'ลำดับย่อย'],
    track: 'intermediate',
    order: 414,
    lessonSlug: 'dp-basics',
    summaryTh: 'ความยาว LIS ที่จบที่แต่ละตัว: เทียบกับตัวก่อนหน้าทุกตัวที่น้อยกว่า แล้วเอาค่ามากสุดของทั้งตาราง',
    howItWorksTh:
      'dp[i] คือความยาว LIS ที่ จบที่ตัว i พอดี เริ่มทุกช่องเป็น 1 เพราะอย่างน้อยก็มี a[i] ตัวเดียว '
      + 'ตัวก่อนหน้า a[i] ใน subsequence คือ a[j] บางตัวที่ j < i และ a[j] < a[i] จึงไล่ j ทุกตัวแล้วอัปเดต dp[i] = max(dp[i], dp[j] + 1) '
      + 'ในภาพช่องสีน้ำเงินคือ dp[i] ที่กำลังคิด ช่องสีม่วงคือ a[j], a[i] และ dp[j] ที่กำลังอ่าน '
      + 'คำตอบคือค่ามากสุดของทุก dp[i] (ไม่ใช่ dp[n - 1]) เพราะ LIS จบที่ตัวไหนก็ได้ ใช้เวลา O(n²)',
    complexity: 'O(n²)',
    Illustration: LisIllustration,
    load: () => import('../algorithms/dp-search/lisQuadratic'),
  },
  {
    slug: 'coin-change',
    name: 'Coin change (3 variants)',
    nameTh: 'Coin change ทั้งสามแบบ',
    tags: ['coin change', 'coins', 'combinations', 'permutations', 'fewest coins', 'min coins', 'dp', 'dynamic programming', 'unbounded', 'เหรียญ', 'นับวิธี', 'เหรียญน้อยสุด', 'ไม่สนลำดับ', 'สนลำดับ'],
    track: 'intermediate',
    order: 415,
    lessonSlug: 'dp-basics',
    summaryTh: 'จ่ายเงิน X บาทด้วยเหรียญที่ใช้ซ้ำได้ นับวิธีแบบไม่สนลำดับ แบบสนลำดับ หรือหาจำนวนเหรียญน้อยสุด สลับลูปนิดเดียวความหมายเปลี่ยน',
    howItWorksTh:
      'โค้ดในบทมีสามลูป เลือกดูทีละแบบได้จากตัวเลือก Variant แบบที่ 1 นับวิธีไม่สนลำดับ ใส่ลูปเหรียญไว้ข้างนอก ทุกวิธีจึงถูกสร้างตามลำดับชนิดเหรียญเสมอ ชุดเหรียญชุดเดียวนับครั้งเดียว '
      + 'แบบที่ 2 นับวิธีสนลำดับ ใส่ลูปเงินไว้ข้างนอก เหรียญสุดท้ายเป็นอะไรก็ได้ 1+4 กับ 4+1 จึงนับเป็นสองวิธี เหมือนขึ้นบันไดทีละมูลค่าเหรียญ '
      + 'แบบที่ 3 เหรียญน้อยสุด เปลี่ยนบวกเป็น min และตั้งค่าเริ่มต้นเป็น INF (จ่ายไม่ได้) ต้องเช็ก fewest[s - c] != INF ก่อนบวก 1 '
      + 'ช่องสีม่วงคือช่องที่ถูกอ่าน (s - c) ช่องสีน้ำเงินคือ s ที่กำลังเติม ลองเหรียญ 1 3 4 กับ X = 6 ได้ 4, 9 และ 2 เหรียญ (greedy จะได้ 3 เหรียญ) ทั้งสามแบบใช้เวลา O(mX)',
    complexity: 'O(m·X)',
    Illustration: CoinChangeIllustration,
    load: () => import('../algorithms/dp-search/coinChange'),
  },
  {
    slug: 'no-three-workdays',
    name: 'No three consecutive workdays',
    nameTh: 'ห้ามทำงานสามวันติด',
    tags: ['no three consecutive', 'workdays', 'state', 'dp state', 'extra dimension', 'rolling array', 'dp', 'dynamic programming', 'ห้ามทำงานสามวันติด', 'หลาย state', 'เพิ่มมิติ', 'เก็บแถวเดียว'],
    track: 'intermediate',
    order: 416,
    lessonSlug: 'dp-basics',
    summaryTh: 'dp ที่ต้องจำมากกว่าตำแหน่ง: dp[i][k] คือเงินมากสุดเมื่อทำงานติดกันมาแล้ว k วัน (k = 0, 1, 2)',
    howItWorksTh:
      'แค่ "เงินมากสุดของ i วันแรก" ไม่พอ เพราะไม่รู้ว่าพรุ่งนี้ทำงานได้ไหม จึงเพิ่มมิติ k = ทำงานติดกันมาแล้วกี่วัน (0, 1 หรือ 2) '
      + 'วันนี้พัก (k = 0) มาจาก state ไหนของเมื่อวานก็ได้ จึงเอา max ของทั้งสาม ทำงานวันแรกของช่วง (k = 1) ต้องพักเมื่อวาน '
      + 'ทำงานวันที่สองติดกัน (k = 2) ต้องเมื่อวานเป็น k = 1 state ที่เป็นไปไม่ได้ใช้ NEG (ในตารางเขียน -) '
      + 'ผังนี้เติมทีละช่องของคอลัมน์ใหม่ nd จากช่องสีม่วงของคอลัมน์เก่า แล้วเขียนทับ dp = nd ตอนจบวัน ใช้แค่คอลัมน์เดียวจึงลดหน่วยความจำเหลือ O(1) ได้ คำตอบคือ max ของสามช่องสุดท้าย',
    complexity: 'O(n)',
    Illustration: WorkdaysIllustration,
    load: () => import('../algorithms/dp-search/noThreeWorkdays'),
  },
  {
    slug: 'water-jug-bfs',
    name: 'Water jug BFS over states',
    nameTh: 'เหยือกน้ำสองใบ (BFS บน state)',
    tags: ['water jug', 'jugs', 'bfs', 'state space', 'state', 'queue', 'shortest', 'visited', 'dist', 'เหยือกน้ำ', 'บีเอฟเอส', 'ก้าวน้อยที่สุด', 'ชั้น', 'คิว'],
    track: 'intermediate',
    order: 312,
    lessonSlug: 'state-space-search',
    summaryTh: 'BFS บน state (a, b) ของเหยือกสองใบ: ไล่เป็นชั้นจาก (0,0) เจอเป้าหมายครั้งแรกคือจำนวนก้าวน้อยที่สุด',
    howItWorksTh:
      'state คือคู่ (a, b) น้ำในเหยือก A กับ B มี (A + 1)(B + 1) แบบ แต่ละ state ทำได้หกอย่าง เติมเต็ม เททิ้ง และเทจากใบหนึ่งไปอีกใบ '
      + 'BFS เริ่มที่ (0,0) ด้วย dist = 0 หยิบ state ที่หัวคิวออกมา ถ้า a หรือ b เท่ากับ D ก็จบ (เจอครั้งแรกคือก้าวน้อยที่สุด เพราะคิวเรียงตามระยะ) '
      + 'ไม่อย่างนั้นลองทั้งหกแบบ ตัวที่ dist ยังเป็น -1 ก็จด dist + 1 แล้วเข้าคิว (จดตอน push ไม่ใช่ตอน pop) ตัวที่เคยเห็นแล้วไม่เข้าคิวซ้ำ '
      + 'ในภาพตารางคือทุก state เลขในช่องคือ dist เส้นประคือรอในคิว ตารางด้านล่างคือ state ที่เจอในแต่ละชั้น ทุก state เข้าคิวไม่เกินหนึ่งครั้ง งานรวมจึงเป็น O(S · 6)',
    complexity: 'O(A·B)',
    Illustration: WaterJugIllustration,
    load: () => import('../algorithms/dp-search/waterJug'),
  },
  {
    slug: 'meet-in-the-middle',
    name: 'Meet in the middle',
    nameTh: 'Meet in the middle',
    tags: ['meet in the middle', 'subset sum', 'subsets', 'binary search', 'upper_bound', 'state space', 'two halves', 'ผลรวม subset', 'แบ่งครึ่ง', 'สองกอง', 'ไล่สองครึ่งแล้วจับคู่'],
    track: 'intermediate',
    order: 313,
    lessonSlug: 'state-space-search',
    summaryTh: 'เลือกของให้น้ำหนักรวมมากสุดแต่ไม่เกิน cap โดยไล่ผลรวม subset ของสองครึ่งแยกกัน แล้วจับคู่ด้วย binary search',
    howItWorksTh:
      'ไล่ทุก subset ของ N ชิ้นตรง ๆ คือ 2^N แต่ถ้าแบ่งของเป็นสองกอง กองซ้ายกับกองขวา แต่ละกองมีผลรวม subset แค่ 2^(N/2) แบบ '
      + 'allSums สร้างผลรวมทั้งหมดโดยเริ่มจาก {0} แล้วใส่ชิ้นทีละชิ้น ทุกผลรวมเดิมต่อด้วย +x อีกชุด (รายการยาวขึ้นเท่าตัว) '
      + 'จากนั้นเรียง R แล้วไล่ s ของ L ทีละตัว ข้ามตัวที่ s > cap ที่เหลือใช้ upper_bound หา R ตัวที่ใหญ่ที่สุดที่ไม่เกิน cap - s (ช่องสีม่วงคือที่พอดี ตัวแดงคือที่เลือก ตัวจางคือใหญ่เกิน) '
      + 'R มี 0 เสมอ จึงมีตัวที่ใช้ได้เสมอ best = max(best, s + ตัวนั้น) งานรวม O(2^(N/2) · N) แทน O(2^N)',
    complexity: 'O(2^(N/2)·N)',
    Illustration: MeetMiddleIllustration,
    load: () => import('../algorithms/dp-search/meetInTheMiddle'),
  },
  {
    slug: 'max-subarray-dc',
    name: 'Maximum subarray (divide and conquer)',
    nameTh: 'Maximum subarray แบบแบ่งครึ่ง',
    tags: ['maximum subarray', 'max subarray', 'divide and conquer', 'recursion', 'crossing', 'suffix', 'prefix', 'kadane', 'แบ่งครึ่ง', 'ผลรวมมากสุดของช่วงที่ติดกัน', 'คร่อมกลาง', 'แบ่ง แก้ รวม'],
    track: 'intermediate',
    order: 215,
    lessonSlug: 'divide-and-conquer',
    summaryTh: 'หาผลรวมมากสุดของช่วงที่ติดกัน โดยแบ่งอาเรย์ครึ่งหนึ่ง แล้วรวมคำตอบจากซ้าย ขวา และช่วงที่คร่อมกลาง',
    howItWorksTh:
      'ช่วงที่ดีที่สุดใน a[l, r) อยู่ได้สามแบบ ทั้งก้อนอยู่ครึ่งซ้าย ทั้งก้อนอยู่ครึ่งขวา หรือ คร่อมกลาง สองแบบแรก recursion จัดการ (ต้นไม้ด้านบน แต่ละโหนดคือช่วง [l, r)) '
      + 'ส่วนแบบคร่อมต้องมีทั้ง a[m - 1] และ a[m] จึงเป็น suffix ของครึ่งซ้ายต่อกับ prefix ของครึ่งขวา สองส่วนนี้เลือกแยกกันได้ '
      + 'ไล่ suffix จาก m - 1 ไปทางซ้ายเก็บผลรวมมากสุดเป็น leftBest แล้วไล่ prefix จาก m ไปทางขวาเก็บ rightBest คำตอบของช่วงนี้คือ max(answer, leftBest + rightBest) '
      + 'ในภาพเส้นประคือจุดกลาง m ช่องสีม่วงคือ suffix ช่องสีส้มคือ prefix ขั้นรวมใช้ O(n) จึงได้ T(n) = 2T(n/2) + O(n) = O(n log n)',
    complexity: 'O(n log n)',
    Illustration: MaxSubarrayIllustration,
    load: () => import('../algorithms/dp-search/maxSubarrayDc'),
  },
];
