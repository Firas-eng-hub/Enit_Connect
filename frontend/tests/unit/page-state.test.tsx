/**
 * @vitest
 * PageState / ErrorState
 */
import { describe, it, expect, vi } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderWithProviders } from '@/test/test-utils';
import { PageState, ErrorState } from '@/shared/ui/PageState';

describe('PageState', () => {
  it('shows the skeleton while loading', () => {
    renderWithProviders(
      <PageState loading skeleton={<p>skeleton</p>}>
        <p>content</p>
      </PageState>
    );
    expect(screen.getByText('skeleton')).toBeInTheDocument();
    expect(screen.queryByText('content')).not.toBeInTheDocument();
  });

  it('shows the error with a working retry action', () => {
    const onRetry = vi.fn();
    renderWithProviders(
      <PageState loading={false} error="boom" onRetry={onRetry}>
        <p>content</p>
      </PageState>
    );
    expect(screen.getByRole('alert')).toHaveTextContent('boom');
    fireEvent.click(screen.getByRole('button'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('shows the empty slot when empty', () => {
    renderWithProviders(
      <PageState loading={false} isEmpty empty={<p>nothing</p>}>
        <p>content</p>
      </PageState>
    );
    expect(screen.getByText('nothing')).toBeInTheDocument();
  });

  it('renders children otherwise', () => {
    renderWithProviders(
      <PageState loading={false}>
        <p>content</p>
      </PageState>
    );
    expect(screen.getByText('content')).toBeInTheDocument();
  });
});

describe('ErrorState', () => {
  it('omits the retry button without onRetry', () => {
    renderWithProviders(<ErrorState message="x" />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
