import { arrayVar, changedCells, describeValue, formatScalar, matrixVar, pairsVar, queueVar, sameValue, stackVar, toShape, dequeVar } from '../../../features/visualizer/varShapes';

describe('varShapes', () => {
  it('formats null as a dash and infinities as ∞', () => {
    expect([null, Infinity, -Infinity, 0, false, 'x'].map((v) => formatScalar(v))).toEqual(['-', '∞', '-∞', '0', 'false', 'x']);
  });

  it('drops empty highlight and unset marks, so equal states compare equal', () => {
    expect(arrayVar([1, 2], { highlight: [], marks: { lo: 0, mid: null, hi: undefined } })).toEqual({ kind: 'array', items: [1, 2], marks: { lo: 0 } });
    expect(arrayVar([1], { marks: { mid: null } })).toEqual({ kind: 'array', items: [1] });
    expect(matrixVar([[1]], [])).toEqual({ kind: 'matrix', rows: [[1]] });
  });

  it('copies its inputs, so later mutation cannot change a recorded step', () => {
    const items = [1, 2];
    const v = queueVar(items);
    items.push(3);
    expect(v).toEqual({ kind: 'queue', items: [1, 2] });
  });

  it('compares values as drawn: a plain array equals an unmarked array shape', () => {
    expect(sameValue([1, 2], arrayVar([1, 2]))).toBe(true);
    expect(sameValue(arrayVar([1, 2], { marks: { lo: 0 } }), arrayVar([1, 2], { marks: { lo: 1 } }))).toBe(false);
    expect(sameValue(arrayVar([1, 2], { highlight: [0] }), arrayVar([1, 2]))).toBe(false);
    expect(sameValue(queueVar([1]), stackVar([1]))).toBe(false);
    expect(sameValue(pairsVar([[1, 2]]), pairsVar([[1, 2]]))).toBe(true);
    expect(sameValue(matrixVar([[1, 2]]), matrixVar([[1, 3]]))).toBe(false);
    expect(sameValue(NaN, NaN)).toBe(true);
    expect(sameValue(1, undefined)).toBe(false);
  });

  it('finds new cells by index for arrays and by count for containers', () => {
    const cells = (a: Parameters<typeof toShape>[0], b: Parameters<typeof toShape>[0]) => [...changedCells(toShape(a), toShape(b))];
    expect(cells([1, 5, 3, 9], [1, 2, 3])).toEqual([1, 3]);
    // Stack push: only the new top.
    expect(cells(stackVar([1, 2, 2]), stackVar([1, 2]))).toEqual([2]);
    // Deque push_front: the new front.
    expect(cells(dequeVar([0, 1, 2]), dequeVar([1, 2]))).toEqual([0]);
    // Pop without push: nothing new.
    expect(cells(queueVar([2, 3]), queueVar([1, 2, 3]))).toEqual([]);
    // Another kind marks no cells (the name carries the change).
    expect(cells(queueVar([1]), [1])).toEqual([]);
  });

  it('describes each shape as text for screen readers', () => {
    expect(describeValue(queueVar([1, 2]))).toBe('front [1, 2] back');
    expect(describeValue(stackVar([1, 2]))).toBe('bottom [1, 2] top');
    expect(describeValue(queueVar([]))).toBe('empty');
    expect(describeValue(pairsVar([[0, null]]))).toBe('[(0, -)]');
    expect(describeValue(arrayVar([7], { marks: { i: 0 } }))).toBe('[7] (i = 0)');
    expect(describeValue(matrixVar([[1, 2], [3, 4]]))).toBe('[1, 2], [3, 4]');
  });
});
