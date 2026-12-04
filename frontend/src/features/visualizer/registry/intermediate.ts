import {
  DeadlineJobsIllustration,
  DpBasicsIllustration,
  FractionalKnapsackIllustration,
  GreedyIllustration,
  MergeSortIllustration,
  PotionsIllustration,
  RefuelIllustration,
  StateSpaceSearchIllustration,
} from '../illustrations/intermediate';
import type { VisualizerEntry } from '../types';

/**
 * Wave W4 intermediate-a (Intermediate): greedy (greedy), merge sort (divide-and-conquer), backtracking / BFS over states (state-space-search), 1D DP (dp-basics).
 * Only this wave edits this file; illustrations go in ../illustrations/intermediate.tsx.
 * How to add an entry: ../ADDING_AN_ALGORITHM.md.
 */
export const entries: VisualizerEntry[] = [
  {
    slug: 'greedy',
    name: 'Greedy: activity selection',
    nameTh: 'กรีดี: เลือกกิจกรรม',
    tags: ['greedy', 'กรีดี', 'ละโมบ', 'activity selection', 'เลือกกิจกรรม', 'interval scheduling', 'sort by end', 'exchange argument', 'intervals'],
    track: 'intermediate',
    order: 110,
    lessonSlug: 'greedy',
    summaryTh: 'เลือกกิจกรรมที่ไม่ทับกันให้ได้มากที่สุด โดยเรียงตามเวลาจบแล้วหยิบอันที่ไม่ทับกับอันล่าสุด',
    howItWorksTh:
      'ถ้าลองเลือกอันที่เริ่มเร็วสุดหรือสั้นสุดก่อน จะเจอกรณีที่พังได้ แต่ถ้าเลือกอันที่ **จบเร็วสุด** ก่อน จะไม่เคยเสียหาย '
      + 'เพราะเปลี่ยนอันแรก (o₁) ของคำตอบที่ดีที่สุดให้เป็นอันที่จบเร็วสุดได้เสมอ (exchange argument) ดังนั้นโค้ดแค่ sort ตามเวลาจบ (เก็บเป็นคู่ (end, start)) '
      + 'แล้วไล่จากซ้ายไปขวา เก็บ lastEnd = เวลาจบของอันล่าสุดที่เลือก ถ้า s >= lastEnd แปลว่าไม่ทับ ก็เลือกเลย (taken++, lastEnd = e) '
      + 'ถ้าไม่ใช่ก็ข้าม ไม่ย้อนกลับมาแก้ ในภาพ แท่งเขียวคืออันที่เลือก แท่งเส้นประขีดฆ่าคืออันที่ทับ เส้นประสีส้มคือ lastEnd',
    complexity: 'O(n log n)',
    Illustration: GreedyIllustration,
    load: () => import('../algorithms/intermediate/activitySelection'),
  },
  {
    slug: 'greedy-deadline-jobs',
    name: 'Greedy: earliest deadline first',
    nameTh: 'กรีดี: กำหนดส่งเร็วทำก่อน',
    tags: ['greedy', 'กรีดี', 'earliest deadline first', 'edf', 'deadline', 'กำหนดส่ง', 'lateness', 'ความสาย', 'scheduling', 'exchange argument', 'adjacent swap'],
    track: 'intermediate',
    order: 111,
    lessonSlug: 'greedy',
    summaryTh: 'ต้องทำทุกงานต่อกัน เรียงตามกำหนดส่งแล้วงานที่สายที่สุดจะสายน้อยที่สุด',
    howItWorksTh:
      'โจทย์ "ต้องทำทุกอย่าง แต่เลือกลำดับได้" คำตอบมักเป็นการเรียงตาม key ที่ถูกต้อง ข้อนี้ key คือกำหนดส่ง (earliest deadline first) '
      + 'เพราะถ้า x อยู่ก่อน y ติดกันแต่ d_x > d_y แล้วสลับ สองงานนี้ยังใช้เวลารวมเท่าเดิม งานหลังในคู่เสร็จที่ F เดิม แต่สายน้อยลง (F - d_x < F - d_y) '
      + 'ส่วนงานที่ขึ้นมาก่อนก็เสร็จเร็วขึ้น ค่าที่แย่ที่สุดจึงไม่เพิ่ม โค้ดเก็บเป็นคู่ (deadline, duration) แล้ว sort จากนั้นไล่ time += t และ worst = max(worst, time - d) '
      + 'แท่งคือช่วงที่งานนั้นทำ เส้นส้มคือกำหนดส่ง ตัวเลขขวาคือ time - d ติดลบคือทัน บวกคือสาย',
    complexity: 'O(n log n)',
    Illustration: DeadlineJobsIllustration,
    load: () => import('../algorithms/intermediate/deadlineJobs'),
  },
  {
    slug: 'greedy-refuel',
    name: 'Greedy + max-heap: refuel stops',
    nameTh: 'กรีดี + max-heap: แวะเติมน้ำมัน',
    tags: ['greedy', 'กรีดี', 'priority queue', 'max-heap', 'refuel', 'เติมน้ำมัน', 'gas station', 'ปั๊ม', 'heap', 'regret', 'เสียดายทีหลัง'],
    track: 'intermediate',
    order: 112,
    lessonSlug: 'greedy',
    summaryTh: 'ขับผ่านปั๊มไปก่อน จดไว้ใน max-heap พอน้ำมันจะหมดค่อยย้อนไปเติมจากปั๊มที่ให้มากสุด',
    howItWorksTh:
      'ตอนขับผ่านปั๊มเราไม่รู้ว่าควรแวะไหม เลยขับไปเรื่อย ๆ แล้วจดน้ำมันของทุกปั๊มที่ผ่านมาใส่ max-heap (passed) '
      + 'พอ reach < target คือน้ำมันจะหมดก่อนถึงเป้า ค่อยทำเหมือนว่าเราแวะปั๊มที่ให้มากที่สุดในที่ผ่านมา (passed.top()) reach += top แล้ว pop และ stops++ '
      + 'ถ้า heap ว่างแปลว่าไม่มีปั๊มให้ย้อนเติมแล้ว ตอบ -1 ที่เลือกอันมากสุดไม่เสียหาย เพราะถ้าคำตอบที่ดีที่สุดแวะอันอื่นตรงนั้น สลับเป็นอันที่มากกว่าก็วิ่งได้ไกลกว่า '
      + 'ทุกปั๊มเข้าออก heap อย่างมากครั้งเดียว ในภาพ แท่งน้ำเงินคือ reach เส้นประส้มคือเป้า วงเขียวคือปั๊มที่อยู่ใน heap วงแดงมีกากบาทคือปั๊มที่เติมไปแล้ว',
    complexity: 'O(n log n)',
    Illustration: RefuelIllustration,
    load: () => import('../algorithms/intermediate/refuelStops'),
  },
  {
    slug: 'greedy-potions',
    name: 'Greedy + min-heap: potions',
    nameTh: 'กรีดี + min-heap: ดื่มยา',
    tags: ['greedy', 'กรีดี', 'priority queue', 'min-heap', 'potions', 'ยา', 'ดื่มยา', 'heap', 'regret', 'undo', 'hp'],
    track: 'intermediate',
    order: 113,
    lessonSlug: 'greedy',
    summaryTh: 'ดื่มทุกขวดไปก่อน ถ้าเลือดติดลบค่อยย้อนไปไม่ดื่มขวดที่ลบเลือดมากสุด',
    howItWorksTh:
      'เดินจากซ้ายไปขวา ดื่มทุกขวดไว้ก่อน (drunk.push(a), hp += a) เพราะตอนเจอยาพิษยังไม่รู้ว่าควรดื่มไหม '
      + 'ถ้าเลือดติดลบ (hp < 0) ค่อยทำเป็นว่าไม่เคยดื่มขวดที่ลบเลือดมากที่สุดในที่ดื่มมา ซึ่งก็คือ top() ของ min-heap: hp -= top แล้ว pop '
      + 'ยังไงก็ต้องทิ้งอย่างน้อยหนึ่งขวด ทิ้งขวดที่ลบมากสุดแล้วเลือดเหลือมากสุด จึงไม่แย่กว่าทิ้งขวดอื่น คำตอบคือขนาดของ heap ตอนจบ '
      + 'ในภาพ กรอบเขียวคือขวดที่ดื่มอยู่ กรอบแดงเส้นประขีดฆ่าคือขวดที่ทิ้งย้อนหลัง แถวล่างคือ heap เรียงจากน้อยไปมาก ตัวแรกคือ top',
    complexity: 'O(n log n)',
    Illustration: PotionsIllustration,
    load: () => import('../algorithms/intermediate/potions'),
  },
  {
    slug: 'greedy-fractional-knapsack',
    name: 'Greedy: fractional knapsack',
    nameTh: 'กรีดี: แบ่งของใส่ถุง (fractional knapsack)',
    tags: ['greedy', 'กรีดี', 'fractional knapsack', 'knapsack', 'ใส่ถุง', 'value per weight', 'มูลค่าต่อน้ำหนัก', 'ตัดแบ่งได้', 'ratio'],
    track: 'intermediate',
    order: 114,
    lessonSlug: 'greedy',
    summaryTh: 'เรียงของตามมูลค่าต่อน้ำหนัก เอาทั้งชิ้นจนใส่ไม่ได้แล้วตัดชิ้นสุดท้ายเท่าที่เหลือ',
    howItWorksTh:
      'ของตัดแบ่งได้ จึงเลือกของที่คุ้มสุด (v/w มากสุด) ก่อนเสมอ โค้ด sort ด้วย comparator v1*w2 > v2*w1 เพื่อเทียบ v/w โดยไม่ต้องหาร '
      + 'แล้วไล่ทีละชิ้น take = min(w, cap) เอาทั้งชิ้นถ้าใส่ได้ ไม่งั้นเอาเท่าที่เหลือ total += v * take / w, cap -= take และ break เมื่อ cap == 0 '
      + 'ที่ถูกเพราะถ้าถุงมีของที่คุ้มน้อยกว่าขณะที่ของคุ้มกว่ายังเหลือ ตักของคุ้มน้อยออกหนึ่งหน่วยแล้วเติมของคุ้มกว่าแทน มูลค่าก็เพิ่มทันที '
      + 'แต่ถ้าตัดแบ่งไม่ได้ (0/1 knapsack) ใช้ท่านี้ไม่ได้ ต้องใช้ DP ในภาพ แถบบนคือถุง ส่วนเขียวคือที่ถูกใช้ แถบล่างคือของแต่ละชิ้น ส่วนทึบคือที่หยิบมา',
    complexity: 'O(n log n)',
    Illustration: FractionalKnapsackIllustration,
    load: () => import('../algorithms/intermediate/fractionalKnapsack'),
  },
  {
    slug: 'divide-and-conquer',
    name: 'Merge sort (divide and conquer)',
    nameTh: 'เมิร์จซอร์ต (แบ่งแล้วชนะ)',
    tags: ['merge sort', 'เมิร์จซอร์ต', 'divide and conquer', 'แบ่งแยกแล้วเอาชนะ', 'divide', 'conquer', 'combine', 'recursion', 'เรียงลำดับ', 'sorting'],
    track: 'intermediate',
    order: 210,
    lessonSlug: 'divide-and-conquer',
    summaryTh: 'เรียงอาเรย์ด้วยการผ่าครึ่ง เรียงสองครึ่ง แล้วรวมสองครึ่งที่เรียงแล้วเข้าด้วยกัน',
    howItWorksTh:
      'Divide and conquer มีสามขั้น แบ่ง (divide) แก้ (conquer) และรวม (combine) mergeSort(l, r) เรียง a[l, r) โดยถ้า r - l <= 1 ก็เป็น base case '
      + 'เรียงอยู่แล้ว ไม่งั้นแบ่งที่ m = (l + r) / 2 เรียกตัวเองกับครึ่งซ้ายและครึ่งขวา (แถบ calls ในภาพคือ recursion ที่ยังเปิดอยู่) '
      + 'พอสองครึ่งเรียงแล้วก็ merge: มีตัวชี้ i ที่หัวครึ่งซ้าย j ที่หัวครึ่งขวา หยิบตัวที่น้อยกว่าใส่ buf[k++] ทีละตัว (เท่ากันหยิบซ้ายก่อน เลยเป็น stable) '
      + 'ครึ่งไหนหมดก็ใส่ที่เหลือของอีกครึ่งต่อท้าย แล้วคัดลอก buf กลับเข้า a แท่งเขียวใต้อาเรย์คือช่วงที่เรียงแล้ว '
      + 'ต้นไม้ recursion สูง log n ชั้น แต่ละชั้น merge รวมกัน O(n) จึงได้ O(n log n)',
    complexity: 'O(n log n)',
    Illustration: MergeSortIllustration,
    load: () => import('../algorithms/intermediate/mergeSort'),
  },
  {
    slug: 'state-space-search',
    name: 'Backtracking with pruning (prime ring)',
    nameTh: 'แบ็คแทร็กกิงและตัดกิ่ง (วงแหวนจำนวนเฉพาะ)',
    tags: ['backtracking', 'แบ็คแทร็ก', 'pruning', 'ตัดกิ่ง', 'state space', 'state space search', 'prime ring', 'วงแหวนจำนวนเฉพาะ', 'dfs', 'recursion', 'undo', 'search tree', 'permutation'],
    track: 'intermediate',
    order: 310,
    lessonSlug: 'state-space-search',
    summaryTh: 'ไล่วางเลข 1..n เป็นวงกลมให้ผลบวกคู่ติดกันเป็นจำนวนเฉพาะ โดยตัดกิ่งที่ผิดกติกาตั้งแต่ตอนวาง',
    howItWorksTh:
      'ถ้าไล่ทุก permutation แล้วค่อยตรวจตอนจบ จะเป็น (n-1)! แบบ แต่ถ้าตรวจตั้งแต่ตอนวางแต่ละตัว วางผิดแค่ตัวเดียวก็ตัดทั้งกิ่งทิ้งได้ (pruning) '
      + 'place(pos) ลองค่า v ตั้งแต่ 2 ถึง n: ข้ามตัวที่ used แล้ว ข้ามตัวที่ ring[pos - 1] + v ไม่ใช่จำนวนเฉพาะ ที่เหลือก็ mark used[v] วางลง ring[pos] เรียก place(pos + 1) '
      + 'แล้ว undo used[v] = false ก่อนลองค่าถัดไป พอ pos == n ก็เช็กคู่สุดท้ายที่วนกลับมาหาตัวแรก ถ้าเป็นจำนวนเฉพาะก็นับเป็นหนึ่งวง '
      + 'ซ้ายคือวงที่กำลังสร้าง (เส้นเขียวคือผลบวกที่ผ่านแล้ว) ขวาคือตารางตัวเลือกของแต่ละตำแหน่ง กากบาทแดงคือกิ่งที่ถูกตัด จุดเขียวทึบคือตัวที่วางอยู่ จุดจางคือตัวที่ undo แล้ว',
    complexity: 'O((n-1)!) worst case',
    Illustration: StateSpaceSearchIllustration,
    load: () => import('../algorithms/intermediate/primeRing'),
  },
  {
    slug: 'dp-basics',
    name: 'DP basics: climbing stairs',
    nameTh: 'ดีพีเบื้องต้น: ขึ้นบันได',
    tags: ['dp', 'dynamic programming', 'ไดนามิกโปรแกรมมิง', 'ดีพี', 'tabulation', 'climbing stairs', 'ขึ้นบันได', 'ways', 'transition', 'base case', '1d dp', 'tribonacci'],
    track: 'intermediate',
    order: 410,
    lessonSlug: 'dp-basics',
    summaryTh: 'นับวิธีขึ้นบันได n ขั้น (ก้าวทีละ 1, 2 หรือ 3) ด้วยตาราง ways ที่เติมจากซ้ายไปขวา',
    howItWorksTh:
      'เขียน DP ด้วยสี่คำถาม: state คือ ways[i] = จำนวนวิธีไปถึงขั้นที่ i พอดี, transition คือก้าวสุดท้ายมาจากขั้น i - 1, i - 2 หรือ i - 3 '
      + 'สามกรณีนี้ไม่ทับกัน เลยบวกกันได้ ways[i] = ways[i-1] + ways[i-2] + ways[i-3], base case คือ ways[0] = 1 (ยืนที่พื้นแล้ว มีหนึ่งวิธีคือไม่ก้าวเลย) '
      + 'และลำดับคือ i จากน้อยไปมาก ทุกช่องที่ ways[i] ต้องอ่านจึงถูกเติมไว้ก่อนเสมอ ในภาพ กรอบหนาคือช่องที่กำลังเติม กรอบเส้นประม่วงคือช่องที่ขั้นนี้อ่านมา '
      + 'กรอบเขียวคือช่องที่เสร็จแล้ว และบวกเสร็จก็ % MOD ทุกครั้ง คำตอบคือ ways[n]',
    complexity: 'O(n)',
    Illustration: DpBasicsIllustration,
    load: () => import('../algorithms/intermediate/climbStairs'),
  },
];
