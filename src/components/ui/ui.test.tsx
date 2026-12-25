import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, test, vi } from 'vitest';

import Button, { ButtonLink } from './Button.tsx';
import TapGuard from './TapGuard.tsx';
import Toggle from './Toggle.tsx';

test('Button never submits a form unless asked, and only takes the classes it needs', () => {
    render(<><Button variant="primary" pill>Go</Button><Button variant="bare" className="nav">Next</Button></>);
    expect(screen.getByText('Go')).toHaveAttribute('type', 'button');
    expect(screen.getByText('Go')).toHaveClass('btn btn--primary btn--pill', { exact: true });
    expect(screen.getByText('Next')).toHaveClass('btn-bare nav', { exact: true });
});

test('ButtonLink keeps outside addresses as they are', () => {
    render(<MemoryRouter><ButtonLink variant="secondary" to="https://ko-fi.com/x">Tip</ButtonLink></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Tip' })).toHaveAttribute('href', 'https://ko-fi.com/x');
});

test('Toggle marks the current option and reports the picked one', () => {
    const onChange = vi.fn();
    render(<Toggle label="Period" options={[{ id: 'week', label: 'This week' }, { id: 'year', label: '2026' }]} value="week" onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'This week' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '2026' })).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByRole('button', { name: '2026' }));
    expect(onChange).toHaveBeenCalledWith('year');
});

test('TapGuard keeps clicks from reaching the slide deck', () => {
    const deck = vi.fn();
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- stands in for the deck
    render(<div onClick={deck}><TapGuard><Button variant="ghost">Share</Button></TapGuard></div>);
    fireEvent.click(screen.getByText('Share'));
    expect(deck).not.toHaveBeenCalled();
});
