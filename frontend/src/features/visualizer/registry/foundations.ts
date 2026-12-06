import { BinarySearchAnswerIllustration, SlidingWindowDistinctIllustration, SlidingWindowFixedIllustration, SortClashIllustration, SortUniqueLowerBoundIllustration, SlidingWindowFlexibleIllustration, TwoPointersDistanceIllustration, TwoPointersIllustration, TwoPointersMergeIllustration } from '../illustrations/foundations';
import type { VisualizerEntry } from '../types';

/**
 * Wave W1 foundations-a (Foundations): sorting (containers-sorting), two pointers (two-pointers), sliding window (sliding-window), binary search on the answer (binary-search-answer).
 * Only this wave edits this file; illustrations go in ../illustrations/foundations.tsx.
 * How to add an entry: ../ADDING_AN_ALGORITHM.md.
 */
export const entries: VisualizerEntry[] = [
  {
    slug: 'two-pointers',
    name: 'Two pointers: pair sum',
    nameTh: 'สองพอยน์เตอร์: หาคู่ที่รวมได้ X',
    tags: ['two pointers', 'สองพอยน์เตอร์', 'พอยน์เตอร์', 'pair sum', 'two sum', 'คู่ที่รวมกัน', 'sorted array', 'อาเรย์ที่เรียงแล้ว', 'l r'],
    track: 'foundations',
    order: 510,
    lessonSlug: 'two-pointers',
    summaryTh: 'หาคู่ในอาเรย์ที่เรียงแล้วที่รวมกันได้ X โดยให้ l กับ r เดินเข้าหากัน ทิ้งตัวที่หมดหวังทีละตัว',
    howItWorksTh:
      'ถ้าลองทุกคู่จะได้ O(N^2) แต่อาเรย์เรียงแล้ว เลยตั้ง l = 0 ที่ซ้ายสุดกับ r = n - 1 ที่ขวาสุด แล้วดู sum = a[l] + a[r] '
      + 'ถ้า sum น้อยกว่า X แปลว่า a[l] เล็กเกินไป เพราะตัวที่เหลือทั้งหมดไม่เกิน a[r] ผลรวมจึงไม่มีทางถึง X ทิ้ง a[l] ได้เลย ขยับ l++ '
      + 'ถ้า sum มากกว่า X ก็กลับกัน a[r] ใหญ่เกินไป ขยับ r-- ถ้าเท่ากับ X ก็เจอคู่แล้ว '
      + 'ทุกครั้งที่ขยับ เราพิสูจน์ได้ว่าตัวที่ทิ้งไม่มีคู่ที่ใช้ได้เหลืออยู่ จึงไม่พลาดคำตอบ และ l กับ r ขยับรวมกันไม่เกิน n ครั้ง เลยเป็น O(N)',
    complexity: 'O(n)',
    Illustration: TwoPointersIllustration,
    load: () => import('../algorithms/foundations/twoPointers'),
  },
  {
    slug: 'two-pointers-distance',
    name: 'Two pointers: pairs within D',
    nameTh: 'สองพอยน์เตอร์: นับคู่ที่ห่างกันไม่เกิน D',
    tags: ['two pointers', 'สองพอยน์เตอร์', 'slow fast', 'slow/fast', 'นับคู่', 'count pairs', 'amortized', 'sorted array', 'i j'],
    track: 'foundations',
    order: 511,
    lessonSlug: 'two-pointers',
    summaryTh: 'นับคู่ i < j ที่ a[j] - a[i] ไม่เกิน D โดย j วิ่งนำ ส่วน i เดินตามเฉพาะตอนที่จำเป็น',
    howItWorksTh:
      'ตรึง j ไว้ก่อน ตัว i ที่จับคู่กับ a[j] ได้คือตัวที่ a[i] >= a[j] - D และเพราะอาเรย์เรียง พวกมันอยู่ติดกันเป็นช่วง [i, j - 1] พอดี '
      + 'พอ j ขยับไปขวา a[j] ใหญ่ขึ้น ขอบซ้ายก็มีแต่ขยับไปขวา ไม่มีทางถอย เลยเก็บไว้ในตัวแปร i แล้วดันตามด้วย while (a[j] - a[i] > d) i++ '
      + 'จากนั้นบวก j - i เข้า pairs ทีเดียว (ถ้ารู้ว่าทั้งก้อนใช้ได้ ให้นับทั้งก้อน) '
      + 'ทำไมยังเป็น O(N) ทั้งที่มี while ซ้อนใน for: เพราะ i ไม่เคยลดลง มันเพิ่มได้ไม่เกิน n ครั้งตลอดทั้งโปรแกรม ไม่ใช่ต่อรอบของ j (amortized analysis)',
    complexity: 'O(n)',
    Illustration: TwoPointersDistanceIllustration,
    load: () => import('../algorithms/foundations/twoPointersDistance'),
  },
  {
    slug: 'sliding-window-fixed',
    name: 'Sliding window: fixed length K',
    nameTh: 'สไลดิงวินโดว์: หน้าต่างยาว K คงที่',
    tags: ['sliding window', 'สไลดิงวินโดว์', 'หน้าต่าง', 'window', 'fixed window', 'หน้าต่างขนาดคงที่', 'running sum', 'ผลรวมช่วง', 'subarray sum'],
    track: 'foundations',
    order: 520,
    lessonSlug: 'sliding-window',
    summaryTh: 'นับว่ามีกี่หน้าต่างยาว K ที่ผลรวมอย่างน้อย X โดยเลื่อนหน้าต่างทีละช่องแล้วแก้ผลรวมแค่สองตัว',
    howItWorksTh:
      'ถ้าบวกใหม่ทุกหน้าต่างจะเสีย O(K) ต่อหน้าต่าง แต่ตอนเลื่อนจาก [i - K, i - 1] ไปเป็น [i - K + 1, i] มีแค่สองตัวที่เปลี่ยน คือ a[i] เข้า และ a[i - K] ออก '
      + 'ผลรวมใหม่เลยเท่ากับผลรวมเก่า + a[i] - a[i - K] เป็น O(1) ต่อการเลื่อนหนึ่งครั้ง '
      + 'เริ่มจากบวกหน้าต่างแรก [0, K - 1] ครั้งเดียว แล้วเลื่อนไปทีละช่องจนสุดอาเรย์ ทุกครั้งเช็กว่า sum >= X ไหม ถ้าใช่ก็ good++ '
      + 'รวมเป็น O(N) ไม่ว่า K จะใหญ่แค่ไหน',
    complexity: 'O(n)',
    Illustration: SlidingWindowFixedIllustration,
    load: () => import('../algorithms/foundations/slidingWindowFixed'),
  },
  {
    slug: 'sliding-window-flexible',
    name: 'Sliding window: stretch and shrink',
    nameTh: 'สไลดิงวินโดว์: หน้าต่างยืดหดได้',
    tags: ['sliding window', 'สไลดิงวินโดว์', 'หน้าต่าง', 'window', 'ยืดหด', 'longest subarray', 'ช่วงที่ยาวที่สุด', 'two pointers', 'sum at most S', 'l r'],
    track: 'foundations',
    order: 521,
    lessonSlug: 'sliding-window',
    summaryTh: 'หาช่วงที่ยาวที่สุดที่ผลรวมไม่เกิน S (ค่าไม่ติดลบ) โดยขยาย r ทีละช่อง แล้วหด l ตราบใดที่ยังเกิน',
    howItWorksTh:
      'ท่ามาตรฐานมีสามขั้น หนึ่ง ขยาย r ไปทางขวาทีละช่อง เติม a[r] เข้าหน้าต่าง สอง ตราบใดที่หน้าต่างผิดเงื่อนไข (sum > S) ให้เอา a[l] ออกแล้ว l++ '
      + 'สาม ตอนนี้ [l, r] คือหน้าต่างที่ใช้ได้ที่ยาวที่สุดที่จบที่ r จดคำตอบ ที่ใช้ได้เพราะค่าไม่ติดลบ ถ้า [l, r] เกิน S แล้ว หน้าต่างที่เริ่มก่อน l ก็ยิ่งเกิน '
      + 'จุดเริ่มที่ใช้ได้เลยขยับไปขวาอย่างเดียว l ไม่ต้องถอย ต้องใช้ while ไม่ใช่ if เพราะบางรอบต้องเอาออกหลายตัวติดกัน '
      + 'r ขยับ N ครั้ง l ขยับรวมไม่เกิน N ครั้งตลอดทั้งโปรแกรม จึงเป็น O(N)',
    complexity: 'O(n)',
    Illustration: SlidingWindowFlexibleIllustration,
    load: () => import('../algorithms/foundations/slidingWindowFlexible'),
  },
  {
    slug: 'binary-search-answer',
    name: 'Binary search on the answer',
    nameTh: 'ตัดครึ่งหาคำตอบ',
    tags: ['binary search', 'binary search the answer', 'ไบนารี', 'ไบนารีเสิร์ช', 'ตัดครึ่ง', 'หาคำตอบ', 'monotone', 'predicate', 'ok(x)', 'feasibility', 'minimise the maximum', 'lo hi mid'],
    track: 'foundations',
    order: 420,
    lessonSlug: 'binary-search-answer',
    summaryTh: 'หาค่าที่น้อยที่สุดที่ "ทำได้" โดยเปลี่ยนคำถามเป็น ok(x) แล้ว binary search บนช่วงของคำตอบ',
    howItWorksTh:
      'แทนที่จะสร้างคำตอบที่ดีที่สุดตรง ๆ ให้ถามว่า "ถ้าคำตอบเป็น x ทำได้ไหม" ตอบด้วย ok(x) ซึ่งต้อง monotone คือเรียง x จากน้อยไปมากแล้วผลเป็น F F F T T T '
      + 'ในตัวอย่างนี้มีเครื่องจักร N เครื่อง เครื่องที่ i ผลิตได้ 1 ชิ้นทุก t วินาที ok(T) ตรวจแบบ greedy ว่าใน T วินาทีรวมกันได้ครบ M ชิ้นไหม (บวก T / t ของทุกเครื่อง หยุดทันทีที่ถึงเป้า กันผลรวมล้น) '
      + 'ใช้ invariant คู่หนึ่ง คือ ok(lo) เป็นเท็จแน่นอน และ ok(hi) เป็นจริงแน่นอน วนตราบที่ hi - lo > 1 ดู mid ถ้า ok(mid) จริงให้ hi = mid ไม่อย่างนั้น lo = mid '
      + 'พอ lo กับ hi ติดกัน hi คือค่าแรกที่ ok เป็นจริง เวลารวม O(C log R) เมื่อช่วงคำตอบกว้าง R และ ok ใช้เวลา C',
    complexity: 'O(n log R)',
    Illustration: BinarySearchAnswerIllustration,
    load: () => import('../algorithms/foundations/binarySearchAnswer'),
  },
  {
    slug: 'sort-adjacent-clash',
    name: 'Sort, then check neighbours',
    nameTh: 'เรียงก่อน แล้วเช็กแค่ตัวที่ติดกัน',
    tags: ['sort', 'เรียง', 'std::sort', 'pair', 'sort pair', 'meeting', 'นัดประชุม', 'interval', 'ช่วง', 'clash', 'ชนกัน', 'adjacent', 'ติดกัน', 'overlap'],
    track: 'foundations',
    order: 210,
    lessonSlug: 'stl-containers-sorting',
    summaryTh: 'มีนัดประชุมสองนัดชนกันไหม ถ้าเรียงตามเวลาเริ่มก่อน ก็เช็กแค่ n - 1 คู่ที่อยู่ติดกันพอ',
    howItWorksTh:
      'โจทย์ที่ดูเหมือนต้องเทียบทุกคู่ (O(N^2)) มักกลายเป็นเดินรอบเดียวหลังจากเรียง เพราะของที่เกี่ยวข้องกันจะมาอยู่ติดกัน '
      + 'แต่ละนัดคือช่วง [s, e) เก็บเป็น pair (s, e) ใน vector พอ sort แล้ว pair เรียงตาม s ก่อน ถ้า s เท่ากันค่อยดู e ให้เอง ไม่ต้องเขียน comparator '
      + 'ถ้ามีนัดชนกันสักคู่ ก็ต้องมีคู่ที่อยู่ติดกันชนกันด้วย จึงเช็กแค่ m[i + 1].first < m[i].second ของ n - 1 คู่ (นัดถัดไปเริ่มก่อนนัดนี้จบ) '
      + 'หน้านี้วาด sort เป็นก้าวเดียว (แถวย้ายไปอยู่ที่ที่เรียงแล้ว) เพราะบทเรียนเรียก std::sort ตรง ๆ ไม่ได้เขียนวิธีเรียงให้ดู '
      + 'เวลารวม O(N log N) จากการเรียง บวก O(N) จากการเดิน',
    complexity: 'O(n log n)',
    Illustration: SortClashIllustration,
    load: () => import('../algorithms/foundations/sortClash'),
  },
  {
    slug: 'two-pointers-merge',
    name: 'Two pointers: merge two sorted arrays',
    nameTh: 'สองพอยน์เตอร์: รวมสองอาเรย์ที่เรียงแล้ว',
    tags: ['two pointers', 'สองพอยน์เตอร์', 'merge', 'รวมอาเรย์', 'merge sorted', 'merge sort', 'std::merge', 'i j', 'stable', 'two arrays'],
    track: 'foundations',
    order: 512,
    lessonSlug: 'two-pointers',
    summaryTh: 'รวมอาเรย์ A กับ B ที่เรียงแล้วให้เป็นอาเรย์เดียวที่เรียง โดย i กับ j ชี้หน้าสุดของแต่ละฝั่งแล้วหยิบตัวที่น้อยกว่า',
    howItWorksTh:
      'สองพอยน์เตอร์ไม่จำเป็นต้องอยู่ในอาเรย์เดียวกัน ให้ i ชี้ใน A และ j ชี้ใน B แล้วหยิบตัวที่น้อยกว่าออกมาใส่ out ทีละตัว '
      + 'ใช้ <= ทำให้ตัวที่เท่ากันจาก A มาก่อนเสมอ พอฝั่งหนึ่งหมด ลูปแรกก็จบ ที่เหลือมีอย่างมากฝั่งเดียว จึงเทลง out ด้วยลูปอีกสองอัน (อันที่ไม่มีของเหลือไม่ทำอะไร) '
      + 'ทุกรอบหยิบออกมาหนึ่งตัว และมีของทั้งหมด N + M ตัว เลยเป็น O(N + M) ขั้นตอนนี้คือหัวใจของ merge sort',
    complexity: 'O(n + m)',
    Illustration: TwoPointersMergeIllustration,
    load: () => import('../algorithms/foundations/twoPointersMerge'),
  },
  {
    slug: 'sliding-window-distinct',
    name: 'Sliding window: distinct values',
    nameTh: 'สไลดิงวินโดว์: นับค่าที่ไม่ซ้ำในหน้าต่าง',
    tags: ['sliding window', 'สไลดิงวินโดว์', 'distinct', 'ไม่ซ้ำ', 'cnt', 'frequency', 'coordinate compression', 'ย่อค่า', 'window', 'count array'],
    track: 'foundations',
    order: 522,
    lessonSlug: 'sliding-window',
    summaryTh: 'นับว่าแต่ละหน้าต่างยาว K มีค่าที่ไม่ซ้ำกันกี่ค่า โดยจดว่าแต่ละค่าอยู่ในหน้าต่างกี่ครั้งใน cnt',
    howItWorksTh:
      'ข้อมูลที่เก็บไม่จำเป็นต้องเป็นผลรวม ให้เก็บ cnt[v] = จำนวนครั้งที่ค่า v อยู่ในหน้าต่าง และ distinct = จำนวนค่าที่ cnt[v] > 0 '
      + 'เติม v: ถ้า cnt[v] เป็น 0 ก่อนเติม แปลว่าเป็นค่าใหม่ distinct++ เอา v ออก: ถ้า cnt[v] กลายเป็น 0 หลังเอาออก ค่านี้หายไปแล้ว distinct-- '
      + 'ถ้าค่าใหญ่จนสร้าง cnt ไม่ได้ ให้ย่อค่าก่อน (coordinate compression): sort แล้ว erase(unique(...)) ได้ค่าที่ต่างกันเรียงแล้ว จากนั้นแทนแต่ละค่าด้วยลำดับของมันด้วย lower_bound '
      + 'add กับ remove เป็น O(1) ส่วนการย่อค่าเป็น O(N log N) รวมเป็น O(N log N)',
    complexity: 'O(n log n)',
    Illustration: SlidingWindowDistinctIllustration,
    load: () => import('../algorithms/foundations/slidingWindowDistinct'),
  },
  {
    slug: 'sort-unique-lower-bound',
    name: 'sort, unique and lower_bound',
    nameTh: 'sort + unique + lower_bound: ค่าที่ต่างกันและตำแหน่งของ x',
    tags: ['sort', 'เรียง', 'unique', 'erase', 'ค่าซ้ำ', 'duplicates', 'lower_bound', 'iterator', 'std::lower_bound', 'distinct', 'ค่าที่ต่างกัน'],
    track: 'foundations',
    order: 211,
    lessonSlug: 'stl-containers-sorting',
    summaryTh: 'หาค่าที่ต่างกันด้วย sort แล้ว erase(unique(...)) จากนั้นถามด้วย lower_bound ว่า x อยู่ในรายการไหม และมีกี่ค่าที่น้อยกว่า x',
    howItWorksTh:
      'unique ยุบสมาชิกที่ติดกันและเท่ากันให้เหลือตัวเดียว ย้ายตัวที่ไม่ซ้ำมาไว้ด้านหน้า แล้วคืน iterator ชี้จุดสิ้นสุดของส่วนนั้น มันไม่ได้ลบอะไรจริง ๆ ต้อง erase ทิ้งเอง '
      + 'และเพราะมันดูแค่ตัวที่ติดกัน ต้อง sort ก่อนทุกครั้ง พอ v เรียงและไม่ซ้ำแล้ว lower_bound(v.begin(), v.end(), x) คืน iterator ไปยังตัวแรกที่ >= x ใน O(log N) (ถ้าไม่มีจะได้ v.end()) '
      + 'ลบด้วย v.begin() ได้ดัชนี = จำนวนค่าที่ต่างกันที่น้อยกว่า x และเช็ก it != v.end() ก่อนอ่าน *it เสมอ หน้านี้วาด sort, unique และ lower_bound อย่างละก้าวเดียว เพราะบทเรียนเรียกมันตรง ๆ',
    complexity: 'O(n log n + q log n)',
    Illustration: SortUniqueLowerBoundIllustration,
    load: () => import('../algorithms/foundations/sortUniqueLowerBound'),
  },
];
