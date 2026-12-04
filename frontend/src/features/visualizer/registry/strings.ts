import type { VisualizerEntry } from '../types';
import { CoveredLengthIllustration, KmpIllustration, MeetingRoomsIllustration, NearestSmallerIllustration, OfflineQueriesIllustration, MonotonicQueueIllustration, MonotonicStackIllustration, RollingHashIllustration, SweepLineIllustration, ZFunctionIllustration } from '../illustrations/strings';

/**
 * Wave W5 intermediate-b (Intermediate): monotonic stack and queue (monotonic-stack-queue), sweep line (sweep-line), KMP, Z-function and rolling hash (string-algorithms).
 * Only this wave edits this file; illustrations go in ../illustrations/strings.tsx.
 * How to add an entry: ../ADDING_AN_ALGORITHM.md.
 */
export const entries: VisualizerEntry[] = [
  {
    slug: 'monotonic-stack',
    name: 'Monotonic stack',
    nameTh: 'โมโนโทนิกสแต็ก',
    tags: ['monotonic stack', 'stack', 'สแต็ก', 'next greater element', 'nge', 'ตัวถัดไปที่มากกว่า', 'pop'],
    track: 'intermediate',
    order: 810,
    lessonSlug: 'monotonic-stack-queue',
    summaryTh: 'หาตัวแรกทางขวาที่มากกว่าของทุกตำแหน่ง โดยใช้ stack ที่ทิ้งตัวที่ไม่มีวันเป็นคำตอบ',
    howItWorksTh:
      'เดินจากซ้ายไปขวา แล้วถือ stack ของ "ดัชนี" ที่ยังรอคำตอบอยู่ พอตัวใหม่ a[i] เดินมา ให้ดูที่ยอด stack '
      + 'ถ้า a[ยอด] < a[i] แปลว่า a[i] คือตัวแรกทางขวาที่มากกว่าของตัวนั้นพอดี จดคำตอบลง nge แล้ว pop ออก ทำซ้ำจนยอดไม่เตี้ยกว่า a[i] '
      + 'แล้วค่อย push i ลงไปรอคำตอบของตัวเอง ค่าใน stack จากล่างขึ้นบนจึงไม่เพิ่มขึ้นเลย '
      + 'ทุกดัชนีถูก push ครั้งเดียวและ pop ได้ไม่เกินครั้งเดียว งานรวมเลยเป็น O(N) ตัวที่ค้างตอนจบไม่มีใครมากกว่า จึงได้ -1',
    complexity: 'O(N)',
    Illustration: MonotonicStackIllustration,
    load: () => import('../algorithms/strings/monotonicStack'),
  },
  {
    slug: 'monotonic-queue',
    name: 'Monotonic queue (sliding window maximum)',
    nameTh: 'โมโนโทนิกคิว (ค่ามากสุดในหน้าต่าง)',
    tags: ['monotonic queue', 'deque', 'ดีคิว', 'sliding window maximum', 'sliding window', 'หน้าต่างเลื่อน', 'ค่ามากสุด', 'pop_back', 'pop_front'],
    track: 'intermediate',
    order: 811,
    lessonSlug: 'monotonic-stack-queue',
    summaryTh: 'หาค่ามากสุดของทุกหน้าต่างยาว K ด้วย deque ของดัชนีที่ค่าลดลงเรื่อย ๆ',
    howItWorksTh:
      'ถ้ามี j < i และ a[j] <= a[i] แล้ว a[j] ไม่มีวันเป็นค่ามากสุดของหน้าต่างไหนอีกเลย เพราะ i มาทีหลังและออกทีหลัง '
      + 'เราเลยเก็บ deque ของดัชนีที่ค่า a[] ลดลงอย่างเคร่งครัดจากหน้าไปหลัง ตัวใหม่ i เข้าทางหลัง: pop_back ทุกตัวที่ค่า <= a[i] ก่อน แล้ว push_back(i) '
      + 'ตัวหน้าสุดหมดอายุเมื่อดัชนีหลุดหน้าต่าง [i-k+1, i] ก็ pop_front ค่ามากสุดของหน้าต่างคือ a[dq.front()] เสมอ '
      + 'ทุกดัชนีเข้า deque ครั้งเดียวและออกได้ครั้งเดียว (ไม่ทางหน้าก็ทางหลัง) รวมแล้ว O(N)',
    complexity: 'O(N)',
    Illustration: MonotonicQueueIllustration,
    load: () => import('../algorithms/strings/monotonicQueue'),
  },
  {
    slug: 'sweep-line',
    name: 'Sweep line',
    nameTh: 'สวีปไลน์ (กวาดเส้น)',
    tags: ['sweep line', 'sweep', 'กวาดเส้น', 'interval', 'ช่วง', 'event', 'เหตุการณ์', 'overlap', 'ซ้อนกัน', 'tie-break'],
    track: 'intermediate',
    order: 910,
    lessonSlug: 'sweep-line',
    summaryTh: 'หาจำนวนช่วงที่ซ้อนกันมากที่สุด โดยแปลงแต่ละช่วงเป็นเหตุการณ์ +1 / -1 แล้วเรียงกับกวาดรอบเดียว',
    howItWorksTh:
      'ช่วงปิด [l, r] หนึ่งช่วงกลายเป็นสองเหตุการณ์: ที่ตำแหน่ง l ช่วงเริ่ม (+1) และที่ตำแหน่ง r ช่วงจบ (-1) '
      + 'เก็บเป็น pair<ตำแหน่ง, ชนิด> โดยชนิด 0 = เริ่ม และ 1 = จบ แล้วเรียงทั้งหมดตามตำแหน่ง ถ้าตำแหน่งเท่ากันชนิด 0 จะมาก่อน '
      + 'เพราะช่วงปิดนับปลายด้วย จากนั้นกวาดเส้นจากซ้ายไปขวา ถือ cur = จำนวนช่วงที่เส้นตัดอยู่ เจอเริ่มก็ cur++ และอัปเดต best เจอจบก็ cur-- '
      + 'สิ่งที่เส้นตัดเปลี่ยนเฉพาะตรงปลายช่วง จึงสนใจแค่ 2N เหตุการณ์ งานทั้งหมดคือเรียง O(N log N) กับเดินอีกรอบเดียว',
    complexity: 'O(N log N)',
    Illustration: SweepLineIllustration,
    load: () => import('../algorithms/strings/sweepLine'),
  },
  {
    slug: 'kmp',
    name: 'KMP / prefix function',
    nameTh: 'เคเอ็มพี (prefix function)',
    tags: ['kmp', 'prefix function', 'pi', 'border', 'string matching', 'pattern', 'หาคำ', 'สตริง', 'string', 'Knuth Morris Pratt'],
    track: 'intermediate',
    order: 1010,
    lessonSlug: 'string-algorithms',
    summaryTh: 'หาตำแหน่งแรกที่ pattern ปรากฏใน text ด้วย prefix function ใน O(N) โดยไม่ย้อน index กลับ',
    howItWorksTh:
      'border ของสตริง u คือสตริงที่เป็นทั้ง prefix และ suffix ของ u แต่ไม่ใช่ u ทั้งก้อน prefix function pi[i] คือความยาว border ที่ยาวที่สุดของ s[0..i] '
      + 'สมมติรู้ pi[i-1] = k แล้ว ถ้า s[i] == s[k] ก็ต่อ border เดิมได้ pi[i] = k + 1 ถ้าไม่เท่าให้ถอยไป border ที่สั้นลง k = pi[k-1] ไปเรื่อย ๆ จนต่อได้หรือ k = 0 '
      + 'k เพิ่มได้ทีละ 1 และถอยรวมกันไม่เกินที่เคยเพิ่ม งานรวมจึงเป็น O(N) '
      + 'หาคำโดยต่อสตริงเป็น pattern + "#" + text แล้วคำนวณ pi ตำแหน่งไหนที่ pi = m แปลว่า pattern ทั้งคำจบตรงนั้น (ตัวคั่น # ทำให้ border ยาวเกิน m ไม่ได้)',
    complexity: 'O(N + M)',
    Illustration: KmpIllustration,
    load: () => import('../algorithms/strings/kmp'),
  },
  {
    slug: 'z-function',
    name: 'Z-function',
    nameTh: 'แซด-ฟังก์ชัน',
    tags: ['z function', 'z-function', 'z array', 'prefix match', 'สตริง', 'string', 'common prefix', 'prefix ร่วม', 'box'],
    track: 'intermediate',
    order: 1011,
    lessonSlug: 'string-algorithms',
    summaryTh: 'หาว่าทุกตำแหน่ง i ของสตริง ตรงกับ prefix ของสตริงเองได้ยาวแค่ไหน ใน O(N)',
    howItWorksTh:
      'z[i] คือความยาวของ prefix ร่วมที่ยาวที่สุดของ s กับ suffix ที่เริ่มที่ i (กำหนด z[0] = 0) ไอเดียคือจำกล่อง [l, r) ที่ขวาสุดเท่าที่เคยเจอ ซึ่งรู้อยู่แล้วว่า s[l..r) = s[0..r-l) '
      + 'ถ้า i อยู่ในกล่อง ตำแหน่ง i ก็หน้าตาเหมือนตำแหน่ง i - l ใน prefix เลยยืมค่า z[i - l] มาเป็นจุดตั้งต้นได้ (แต่ไม่เกินขอบกล่อง) แล้วค่อยเทียบต่อเองจากตรงนั้น '
      + 'ถ้า i + z[i] เกิน r ก็ได้กล่องใหม่ ทุกครั้งที่ while เทียบสำเร็จ r ขยับไปขวา และ r ไม่เกิน n งานรวมเลยเป็น O(n)',
    complexity: 'O(N)',
    Illustration: ZFunctionIllustration,
    load: () => import('../algorithms/strings/zFunction'),
  },
  {
    slug: 'rolling-hash',
    name: 'Polynomial / rolling hash',
    nameTh: 'โรลลิงแฮช (polynomial hashing)',
    tags: ['hash', 'hashing', 'rolling hash', 'polynomial hash', 'แฮช', 'substring', 'prefix hash', 'mod', 'collision', 'mulmod', '2^61-1'],
    track: 'intermediate',
    order: 1012,
    lessonSlug: 'string-algorithms',
    summaryTh: 'เทียบว่า substring สองชิ้นเท่ากันไหมใน O(1) ด้วย prefix hash และ pw',
    howItWorksTh:
      'hashing แปลงสตริงเป็นตัวเลขตัวเดียว H(s) = (s0*B^(k-1) + s1*B^(k-2) + ... + s(k-1)) mod M เก็บ hash ของทุก prefix h[i] = H(s[0..i)) กับ pw[i] = B^i ไว้ '
      + 'แล้ว hash ของ substring ใด ๆ คือ h[l+k] - h[l] * B^k (mod M) คิดเหมือน prefix sums แต่ต้องคูณ B^k เพื่อเลื่อนหลักของ h[l] ให้ตรงกันก่อนลบ '
      + 'ใช้ M = 2^61 - 1 (จำนวนเฉพาะ) คูณผ่าน unsigned __int128 แล้วลดด้วยทริก 2^61 = 1 ส่วน base มาจาก rng() % (MOD - 1000) + 500 ตัวเลือกใน Edit input ใช้กำหนดว่า rng() ได้ค่าอะไร '
      + 'สตริงเท่ากัน hash เท่ากันแน่นอน ส่วนต่างกันแต่ hash บังเอิญเท่ากัน (collision) เกิดได้ แต่ถ้า M ใหญ่โอกาสต่อการเทียบหนึ่งครั้งเล็กมาก เตรียม O(n) แล้วตอบคำถามละ O(1)',
    complexity: 'O(N + Q)',
    Illustration: RollingHashIllustration,
    load: () => import('../algorithms/strings/rollingHash'),
  },
  {
    slug: 'nearest-smaller',
    name: 'Nearest smaller on both sides',
    nameTh: 'ตัวที่เล็กกว่าที่ใกล้ที่สุดทั้งสองข้าง',
    tags: ['monotonic stack', 'nearest smaller', 'ตัวที่เล็กกว่า', 'L R', 'previous smaller', 'next smaller', 'histogram', 'ฮิสโตแกรม', 'st.clear', 'สแต็ก'],
    track: 'intermediate',
    order: 812,
    lessonSlug: 'monotonic-stack-queue',
    summaryTh: 'หา L[i] และ R[i] คือดัชนีของตัวที่น้อยกว่า a[i] ใกล้ที่สุดทางซ้ายและทางขวา ด้วย stack สองรอบ',
    howItWorksTh:
      'เดินซ้ายไปขวาเพื่อหา L: ไล่ pop ตัวบนยอดที่ a[top] >= a[i] ออกให้หมด แล้วยอดที่เหลือคือตัวแรกทางซ้ายที่น้อยกว่า (ถ้า stack ว่างได้ -1 คือกำแพงซ้าย) ก่อน push i จากนั้น st.clear() แล้วเดินขวาไปซ้ายด้วยท่าเดียวกันเพื่อหา R (ถ้าว่างได้ n คือกำแพงขวา) ค่า -1 กับ n เป็นกำแพงนอกอาเรย์ ช่วงระหว่าง L[i] กับ R[i] (ไม่รวมปลาย) จึงยาว R[i] - L[i] - 1 เสมอ แต่ละรอบทุกดัชนีถูก push และ pop ไม่เกินครั้งเดียว รวมแล้ว O(N)',
    complexity: 'O(N)',
    Illustration: NearestSmallerIllustration,
    load: () => import('../algorithms/strings/nearestSmaller'),
  },
  {
    slug: 'covered-length',
    name: 'Sweep line: covered length',
    nameTh: 'สวีปไลน์: ความยาวที่มีช่วงคลุม',
    tags: ['sweep line', 'covered length', 'union of intervals', 'ความยาวที่มีช่วงคลุม', 'ช่วง', 'event', 'เหตุการณ์', 'cur', 'covered'],
    track: 'intermediate',
    order: 911,
    lessonSlug: 'sweep-line',
    summaryTh: 'หาความยาวรวมของส่วนที่มีช่วงคลุมอย่างน้อยหนึ่งช่วง โดยกวาดเหตุการณ์ +1 / -1 แล้วบวกช่องว่างตอนที่ cur > 0',
    howItWorksTh:
      'แต่ละช่วงเป็นเหตุการณ์ (l, +1) และ (r, -1) เรียงตามตำแหน่งแล้วเดินทีละเหตุการณ์ ระหว่างเหตุการณ์สองอันที่ติดกัน cur ไม่เปลี่ยน ถ้า cur > 0 แปลว่าทั้งช่องว่างมีช่วงคลุมอยู่ จึงบวก ev[i].first - ev[i-1].first เข้า covered ก่อน แล้วค่อย cur += ev[i].second ส่วนลำดับเหตุการณ์ที่ตำแหน่งเท่ากันไม่มีผล เพราะห่างกัน 0 งานทั้งหมดคือเรียง O(N log N) กับเดินรอบเดียว',
    complexity: 'O(N log N)',
    Illustration: CoveredLengthIllustration,
    load: () => import('../algorithms/strings/coveredLength'),
  },
  {
    slug: 'meeting-rooms',
    name: 'Sweep line: meeting rooms',
    nameTh: 'สวีปไลน์: แจกห้องประชุม',
    tags: ['sweep line', 'meeting rooms', 'ห้องประชุม', 'set', 'freeRooms', 'half-open', 'ครึ่งเปิด', 'interval scheduling', 'เซต'],
    track: 'intermediate',
    order: 912,
    lessonSlug: 'sweep-line',
    summaryTh: 'แจกห้องประชุมโดยใช้ห้องว่างที่เลขน้อยที่สุดเสมอ ด้วย sweep ที่ถือ set ของห้องว่าง',
    howItWorksTh:
      'ประชุมช่วงครึ่งเปิด [s, e) แตกเป็นเหตุการณ์ (s, 1, i) เริ่ม และ (e, 0, i) จบ เรียงโดยจบมาก่อนเริ่มเมื่อเวลาเท่ากัน แล้วกวาดพร้อมถือ set<int> freeRooms เจอจบก็คืนห้องเข้าเซต เจอเริ่มถ้าเซตว่างก็เปิดห้องใหม่ room[id] = ++opened ไม่อย่างนั้นใช้ห้องที่เลขน้อยสุด *freeRooms.begin() แล้ว erase ออก ได้จำนวนห้องที่ต้องใช้กับห้องของแต่ละประชุม รวม O(N log N)',
    complexity: 'O(N log N)',
    Illustration: MeetingRoomsIllustration,
    load: () => import('../algorithms/strings/meetingRooms'),
  },
  {
    slug: 'sweep-offline-queries',
    name: 'Sweep line: offline queries',
    nameTh: 'สวีปไลน์: คำถามแบบออฟไลน์',
    tags: ['sweep line', 'offline', 'ออฟไลน์', 'queries', 'คำถาม', 'point query', 'answer', 'tie-break', 'cur'],
    track: 'intermediate',
    order: 913,
    lessonSlug: 'sweep-line',
    summaryTh: 'ตอบว่าจุดแต่ละจุดมีช่วงปิดคลุมอยู่กี่ช่วง โดยใส่คำถามเป็นเหตุการณ์แล้วกวาดรอบเดียว',
    howItWorksTh:
      'อ่านทั้งช่วงและคำถามมาให้หมดก่อน (offline) แล้วใส่คำถามเป็นเหตุการณ์อีกชนิด (p, 1, j) พร้อมดัชนีข้อ j ที่ตำแหน่งเท่ากันเรียง เปิด (0) → ถาม (1) → ปิด (2) เพื่อให้จุดที่ถามเห็นทั้งช่วงที่เพิ่งเปิดและช่วงที่กำลังจะปิด พอเส้นกวาดเจอคำถามก็เขียน answer[id] = cur ลงช่องของข้อนั้น เจอเปิดก็ cur++ เจอปิดก็ cur-- รวม O((N + Q) log (N + Q))',
    complexity: 'O((N + Q) log (N + Q))',
    Illustration: OfflineQueriesIllustration,
    load: () => import('../algorithms/strings/offlineQueries'),
  },
];
