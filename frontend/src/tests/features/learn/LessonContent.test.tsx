import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import LessonContent from '../../../features/learn/LessonContent';
import { prepareLessonHtml } from '../../../features/learn/lessonHtml';
import type { LearnLessonProblem } from '../../../types';

jest.mock('../../../features/learn/lessonHtml', () => {
  const actual = jest.requireActual('../../../features/learn/lessonHtml');
  return { ...actual, prepareLessonHtml: jest.fn() };
});
const { prepareLessonHtml: realPrepare } = jest.requireActual('../../../features/learn/lessonHtml');
beforeEach(() => { jest.mocked(prepareLessonHtml).mockImplementation(realPrepare); });

const problems: LearnLessonProblem[] = [{
  position: 1, role: 'practice', available: true, id: 'P0150', title: 'Subarray Sum K', difficulty: 1300,
  problemType: 'standard', status: 'not_tried', bestScore: null, caseStatuses: [],
}];

const html = [
  '<h2 id="ไอเดีย">ไอเดีย</h2>',
  '<p>ลองดูรูปนี้ <img src="{{ASSET_BASE}}/figure-1.png" alt="รูป"></p>',
  '<div data-lesson="code-tabs"><pre><code class="language-cpp">int a;</code></pre><pre><code class="language-python">a = 0</code></pre></div>',
  '<div data-lesson="problem" data-problem="P0150"></div>',
].join('');

const renderContent = () => render(
  <MemoryRouter initialEntries={['/learn/foundations/prefix-sums']}>
    <Routes>
      <Route path="/learn/:track/:lesson" element={<LessonContent lessonSlug="prefix-sums" html={html} problems={problems} />} />
      <Route path="/problems/:id" element={<p>problem page</p>} />
    </Routes>
  </MemoryRouter>,
);

describe('LessonContent', () => {
  it('renders the lesson with resolved image URLs', () => {
    renderContent();
    expect(screen.getByRole('heading', { name: 'ไอเดีย' })).toHaveAttribute('id', 'ไอเดีย');
    expect(screen.getByAltText('รูป').getAttribute('src')).toMatch(/\/learn\/lessons\/prefix-sums\/assets\/figure-1\.png$/);
  });

  it('reuses the prepared lesson when it is opened again unchanged, and redoes it when it changed', () => {
    const prepare = jest.mocked(prepareLessonHtml);
    const view = (slug: string, body: string, list: LearnLessonProblem[]) => render(
      <MemoryRouter><LessonContent lessonSlug={slug} html={body} problems={list} /></MemoryRouter>,
    );
    view('reuse-check', html, problems).unmount();
    view('reuse-check', html, problems.map((p) => ({ ...p }))).unmount();
    expect(prepare).toHaveBeenCalledTimes(1);
    view('reuse-check', html, [{ ...problems[0], status: 'solved' }]).unmount();
    view('reuse-check', `${html}<p>new</p>`, problems).unmount();
    expect(prepare).toHaveBeenCalledTimes(3);
  });

  it('switches code tabs by click and arrow keys', () => {
    renderContent();
    const python = screen.getByRole('tab', { name: 'Python' });
    fireEvent.click(python);
    expect(python).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(python, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'C++' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'C++' })).toHaveFocus();
  });

  it('jumps to the first and last tab with Home and End', () => {
    renderContent();
    const cpp = screen.getByRole('tab', { name: 'C++' });
    fireEvent.keyDown(cpp, { key: 'End' });
    expect(screen.getByRole('tab', { name: 'Python' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Python' })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Python' }), { key: 'Home' });
    expect(cpp).toHaveAttribute('aria-selected', 'true');
    expect(cpp).toHaveFocus();
  });

  it('keeps the copy button out of the tab list', () => {
    renderContent();
    const list = screen.getByRole('tablist', { name: 'Code language' });
    expect([...list.children].every((child) => child.getAttribute('role') === 'tab')).toBe(true);
    expect(list.parentElement?.querySelector(':scope > [data-lesson="copy"]')).not.toBeNull();
  });

  it('copies the visible code', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    renderContent();
    const copy = screen.getByRole('button', { name: 'Copy' });
    await act(async () => { fireEvent.click(copy); });
    expect(writeText).toHaveBeenCalledWith('int a;');
    expect(copy).toHaveTextContent('Copied');
    expect(screen.getByRole('status')).toHaveTextContent('Copied');
  });

  it('opens a problem card link inside the app', () => {
    renderContent();
    fireEvent.click(screen.getByRole('link', { name: 'Open problem' }));
    expect(screen.getByText('problem page')).toBeInTheDocument();
  });
});
