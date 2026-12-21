/**
 * Behavior guards for the branded route loader:
 *  - the pending marker mounts immediately so Flow Gate sees a lazy route,
 *  - the visual waits briefly so fast navigations do not flash,
 *  - once shown it exposes one polite status and plays the Blender logo intro,
 *  - it clears its timer cleanly on unmount.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { PageLoader, AppInitLoader } from '../loaders';

describe('PageLoader (branded route transition)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('mounts its pending marker immediately but keeps the visual hidden', () => {
    const { container } = render(<PageLoader />);
    const loader = container.querySelector('[data-aqv-loader]');
    expect(loader).toBeInTheDocument();
    expect(loader).toHaveAttribute('data-visible', 'false');
  });

  it('reveals a single polite status and starts the logo intro only after 180ms', () => {
    const { container } = render(<PageLoader />);
    // The intro mounts with the visual so its 800ms draw starts on screen.
    expect(container.querySelector('[data-aqv-logo-intro]')).not.toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(180);
    });
    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toHaveAttribute('dir', 'rtl');
    expect(status).toHaveAttribute('data-visible', 'true');
    const intro = container.querySelector('[data-aqv-logo-intro]');
    expect(intro).toBeInTheDocument();
    expect(intro).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelectorAll('[data-aqv-logo-intro]')).toHaveLength(1);
  });

  it('clears its delay timer on unmount (cannot get stuck / leak)', () => {
    const clearSpy = vi.spyOn(globalThis, 'clearTimeout');
    const { unmount } = render(<PageLoader />);
    unmount();
    expect(clearSpy).toHaveBeenCalled();
    clearSpy.mockRestore();
  });
  it('finishes the legacy init only after the logo intro has drawn and calls onDone once', () => {
    const onDone = vi.fn();
    const { container } = render(<AppInitLoader onDone={onDone} />);

    act(() => vi.advanceTimersByTime(700));
    expect(onDone).not.toHaveBeenCalled();
    expect(container.querySelector("[data-aqv-logo-intro]")).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(200));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(container.querySelector("[data-aqv-logo-intro]")).not.toBeInTheDocument();

    act(() => vi.advanceTimersByTime(500));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

});
