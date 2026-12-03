import { normalize, rank, scoreFields, type FuzzyField } from '../../../features/spotlight/fuzzy';

interface Item { id: string; title: string; attempted?: boolean }

const fieldsOf = (item: Item): FuzzyField[] => [{ text: item.title }, { text: item.id, isId: true }];
const item = (id: string, title: string): Item => ({ id, title });

describe('normalize', () => {
  it('lower-cases, treats _ - . as spaces, collapses whitespace and trims', () => {
    expect(normalize('  Lazy_Segment--Tree.v2   X ')).toBe('lazy segment tree v2 x');
  });
});

describe('fuzzy scorer', () => {
  it('exact id scores 1000', () => {
    expect(scoreFields('a1', fieldsOf(item('a1', 'Zed')))?.score).toBe(1000);
  });

  it('id prefix beats title substring', () => {
    const hits = rank('a1', [item('zz', 'Data1'), item('a1x', 'Q')], fieldsOf);
    expect(hits.map((h) => h.item.id)).toEqual(['a1x', 'zz']);
  });

  it('title prefix, then word prefix, then substring', () => {
    const items = [item('c', 'Bisegment'), item('b', 'Lazy Segment'), item('a', 'Segment Tree')];
    const hits = rank('seg', items, fieldsOf);
    expect(hits.map((h) => [h.item.title, h.score])).toEqual([
      ['Segment Tree', 800],
      ['Lazy Segment', 750],
      ['Bisegment', 700],
    ]);
  });

  it('all words in any order', () => {
    expect(scoreFields('tree seg', [{ text: 'Segment Tree' }])?.score).toBe(600);
  });

  it('a swapped pair is one typo', () => {
    expect(scoreFields('sgement', [{ text: 'Segment Tree' }])?.score).toBe(340);
  });

  it('two typos allowed from 8 characters', () => {
    expect(scoreFields('knapsakc', [{ text: 'Knapsack Problem' }])?.score).toBe(340);
    // two transpositions: knpasakc -> knapsack
    expect(scoreFields('knpasakc', [{ text: 'Knapsack Problem' }])?.score).toBe(280);
  });

  it('only one typo allowed from 4 to 7 characters', () => {
    // sgemnet -> segment is two transpositions; with no subsequence either, nothing matches
    expect(scoreFields('sgemnet', [{ text: 'Segment Tree' }])).toBeNull();
    expect(scoreFields('segmnet', [{ text: 'Segment Tree' }])?.score).toBe(340); // one transposition
  });

  it('a 3-character query with one error gets no typo tier', () => {
    // snt is one substitution from "ent" (a typo hit would be 340); it is only a
    // subsequence: s..n.t spans 7 characters, 4 skipped -> 200 - 20
    expect(scoreFields('snt', [{ text: 'Segment' }])?.score).toBe(180);
  });

  it('short queries get no typo tier', () => {
    const hit = scoreFields('sge', [{ text: 'Segment' }]);
    expect(hit).not.toBeNull();
    const score = hit?.score ?? 0;
    // tier 7 scores are 400 - 60 x errors, i.e. 280..400; a subsequence hit is at most 200
    expect(score).toBeLessThanOrEqual(200);
    expect(score).toBeGreaterThanOrEqual(50);
  });

  it('Thai: partial title is a substring hit', () => {
    expect(scoreFields('ค้นหา', [{ text: 'ต้นไม้ค้นหา' }])?.score).toBe(700);
  });

  it('Thai: a missing tone mark is a typo hit', () => {
    const score = scoreFields('ตนไม', [{ text: 'ต้นไม้ค้นหา' }])?.score ?? 0;
    expect(score).toBeGreaterThanOrEqual(280);
    expect(score).toBeLessThanOrEqual(340);
  });

  it('no match returns null', () => {
    expect(scoreFields('qqqq', [{ text: 'Segment' }])).toBeNull();
  });

  it('ranges mark the matched part', () => {
    expect(scoreFields('seg', [{ text: 'Lazy Segment' }])?.ranges).toEqual([[5, 8]]);
  });

  it('ranges index into the original text, not the normalized one', () => {
    const hit = scoreFields('segment tree', [{ text: '  Lazy   Segment__Tree' }]);
    expect(hit?.score).toBe(750);
    expect(hit?.ranges).toEqual([[9, 22]]);
  });

  describe('Thai ranges never split a base consonant from its marks', () => {
    const title = 'ต้นไม้ค้นหา';
    const isMark = (ch: string | undefined): boolean => ch !== undefined && /\p{M}/u.test(ch);
    const expectWholeClusters = (ranges: [number, number][] | undefined): void => {
      for (const [start, end] of ranges ?? []) {
        expect(isMark(title[start])).toBe(false);
        expect(isMark(title[end])).toBe(false);
      }
    };

    it('a one-letter query takes the tone mark after it', () => {
      const ranges = scoreFields('ต', [{ text: title }])?.ranges;
      expect(ranges).toEqual([[0, 2]]);
      expectWholeClusters(ranges);
    });

    it('a query ending on a base consonant takes that consonant\'s marks', () => {
      const ranges = scoreFields('ต้นไม', [{ text: title }])?.ranges;
      expect(ranges).toEqual([[0, 6]]);
      expectWholeClusters(ranges);
    });

    it('a query starting on a mark starts at the base consonant', () => {
      const ranges = scoreFields('้นห', [{ text: title }])?.ranges;
      expect(ranges).toEqual([[6, 10]]);
      expectWholeClusters(ranges);
    });

    it('all-words ranges are widened too', () => {
      const ranges = scoreFields('ค ต', [{ text: title }])?.ranges;
      expect(ranges).toEqual([[0, 2], [6, 8]]);
      expectWholeClusters(ranges);
    });
  });

  it('reports which field matched', () => {
    const hit = scoreFields('a1', fieldsOf(item('a1', 'Zed')));
    expect(hit?.field).toBe(1);
    expect(hit?.ranges).toEqual([[0, 2]]);
  });

  it('tie-break puts touched problems first', () => {
    const items: Item[] = [
      { id: 'p1', title: 'Graph A', attempted: false },
      { id: 'p2', title: 'Graph B', attempted: true },
    ];
    const hits = rank('graph', items, fieldsOf, (a, b) => Number(b.attempted) - Number(a.attempted));
    expect(hits[0].score).toBe(hits[1].score);
    expect(hits.map((h) => h.item.id)).toEqual(['p2', 'p1']);
  });

  it('breaks remaining ties by the shorter title and honours limit', () => {
    const items = [item('x', 'Graph 10'), item('y', 'Graph long'), item('z', 'Graph 2')];
    expect(rank('graph', items, fieldsOf).map((h) => h.item.id)).toEqual(['z', 'x', 'y']);
    expect(rank('graph', items, fieldsOf, undefined, 1).map((h) => h.item.id)).toEqual(['z']);
  });

  it('breaks the last tie by natural id order, not title order', () => {
    // same score, no tieBreak, same title length: P2 before P10 although "Graph A" < "Graph B"
    const items = [item('P10', 'Graph A'), item('P2', 'Graph B')];
    expect(rank('graph', items, fieldsOf, () => 0).map((h) => h.item.id)).toEqual(['P2', 'P10']);
  });

  it('falls back to the first field for the last tie-break when no field is an id', () => {
    const items = [{ title: 'Graph 10' }, { title: 'Graph 9x' }];
    expect(rank('graph', items, (x) => [{ text: x.title }]).map((h) => h.item.title)).toEqual(['Graph 9x', 'Graph 10']);
  });

  // A blow-up guard, not a benchmark: the old O(n·q²) typo tier was ~10x slower. The real
  // budget (8 ms per keystroke) is measured in plain Node; under jest's parallel load only
  // a median far above it means a regression.
  describe('ranks 2,000 titles with a median under 200 ms', () => {
    const asciiWords = ['tree', 'graph', 'segment', 'knapsack', 'dijkstra', 'flow', 'string', 'hash'];
    const thaiWords = ['ต้นไม้ค้นหา', 'กราฟสั้นที่สุด', 'การแบ่งครึ่ง', 'สตริง', 'ตารางแฮช', 'กำหนดการพลวัต', 'ไหลในเครือข่าย', 'เซ็กเมนต์ทรี'];
    const makeItems = (prefix: string, words: string[]): Item[] =>
      Array.from({ length: 2000 }, (_, i) => item(`P${String(i).padStart(4, '0')}`, `${prefix} ${i} ${words[i % words.length]}`));

    // Warm up once, then the median of 5 timed runs.
    const medianMs = (query: string, items: Item[]): number => {
      expect(rank(query, items, fieldsOf).length).toBeGreaterThan(0);
      const times = Array.from({ length: 5 }, () => {
        const start = performance.now();
        rank(query, items, fieldsOf);
        return performance.now() - start;
      }).sort((x, y) => x - y);
      return times[2];
    };

    it('English titles', () => {
      expect(medianMs('problme 15', makeItems('Problem', asciiWords))).toBeLessThan(200);
    });

    it('Thai titles', () => {
      expect(medianMs('ตนไม้คน', makeItems('โจทย์', thaiWords))).toBeLessThan(200);
    });
  });
});
