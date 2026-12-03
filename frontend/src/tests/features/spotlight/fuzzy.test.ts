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
    const hit = scoreFields('knapsakc', [{ text: 'Knapsack Problem' }]);
    expect(hit).not.toBeNull();
    expect(hit?.score).toBeGreaterThanOrEqual(280);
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

  it('breaks remaining ties by shorter text, then natural order, and honours limit', () => {
    const items = [item('x', 'Graph 10'), item('y', 'Graph 9x'), item('z', 'Graph 2')];
    expect(rank('graph', items, fieldsOf).map((h) => h.item.id)).toEqual(['z', 'y', 'x']);
    expect(rank('graph', items, fieldsOf, undefined, 1).map((h) => h.item.id)).toEqual(['z']);
  });

  it('ranks 2,000 titles in under 50 ms', () => {
    const words = ['tree', 'graph', 'segment', 'knapsack', 'dijkstra', 'flow', 'string', 'hash'];
    const items = Array.from({ length: 2000 }, (_, i) => item(`P${String(i).padStart(4, '0')}`, `Problem ${i} ${words[i % words.length]}`));
    rank('problme 15', items, fieldsOf); // warm-up
    const start = performance.now();
    const hits = rank('problme 15', items, fieldsOf);
    const elapsed = performance.now() - start;
    expect(hits.length).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(50);
  });
});
