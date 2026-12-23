import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';

let mockMode = 'success';

vi.mock('../../resources/UserResourceContext.tsx', () => ({
  __esModule: true,
  useStatsResources: () => {
    if (mockMode === 'error') {
      return { user: { read: () => { throw Object.assign(new Error('boom'), { status: 500 }) } } };
    }
    if (mockMode === 'empty') {
      return { user: { read: () => { throw Object.assign(new Error('no data'), { status: 404 }) } } };
    }
    return {
      user: { read: () => ({ displayName: 'Alice', tag: '1234', icon: 'avatar.png', level: mockMode === 'noLevel' ? null : 30 }) },
    };
  },
}));

vi.mock('../../resources/analytics.ts', () => ({
  __esModule: true,
  trackEvent: vi.fn(),
}));

import UserIntro from './UserIntro.tsx';
import ErrorBoundary from '../error/ErrorBoundary.tsx';
import StatDisplayError from '../error/StatDisplayError.tsx';
import { NextSlide } from '../layout/SlideDeck.tsx';

/** Mounted as SlideDeck does, inside its error boundary. */
function renderSlide() {
  return render(
    <MemoryRouter>
      <ErrorBoundary fallback={(err) => <StatDisplayError error={err} />}>
        <UserIntro year="2025" />
      </ErrorBoundary>
    </MemoryRouter>
  );
}

afterEach(() => {
  mockMode = 'success';
  vi.clearAllMocks();
});

it('renders the player name when the user resource resolves', () => {
  mockMode = 'success';
  renderSlide();
  expect(screen.getByText('Alice#1234')).toBeInTheDocument();
});

it('leaves out the level badge when the level is unknown', () => {
  mockMode = 'noLevel';
  renderSlide();
  expect(screen.getByText('Alice#1234')).toBeInTheDocument();
  expect(screen.queryByText(/lvl/i)).not.toBeInTheDocument();
});

it('shows the error fallback when the user resource fails', () => {
  mockMode = 'error';
  renderSlide();
  expect(screen.getByText("We couldn't load this stat")).toBeInTheDocument();
});

it('shows the empty state rather than an error when there is no data', () => {
  mockMode = 'empty';
  renderSlide();
  expect(screen.getByText('Nothing to show here')).toBeInTheDocument();
});

it('the continue cue moves to the next slide, so mouse users are not stuck', () => {
  const next = vi.fn();
  render(
    <MemoryRouter>
      <NextSlide.Provider value={next}>
        <UserIntro year="2025" />
      </NextSlide.Provider>
    </MemoryRouter>
  );
  fireEvent.click(screen.getByRole('button', { name: /continue/i }));
  expect(next).toHaveBeenCalledTimes(1);
});
