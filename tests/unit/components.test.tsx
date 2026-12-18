// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Button } from '@/components/ui/button';
import { MoneyDisplay } from '@/components/ui/money-display';
import { EmptyState } from '@/components/ui/states';
import { TransactionRow } from '@/components/ui/transaction-row';
import type { TransactionDTO } from '@/types/finance';

describe('KAASU Reusable UI Components', () => {
  it('renders a navigation action as one link without a nested button', () => {
    render(
      <Button asChild>
        <a href="/home">Overview link</a>
      </Button>,
    );
    expect(screen.getByRole('link', { name: 'Overview link' })).toHaveAttribute('href', '/home');
    expect(screen.queryByRole('button', { name: 'Overview link' })).not.toBeInTheDocument();
  });

  it('renders INR formatted paise with tabular-nums', () => {
    render(<MoneyDisplay paise={12500075} tone="income" showSign />);
    const el = screen.getByText('+₹1,25,000.75');
    expect(el).toBeInTheDocument();
    expect(el.className).toContain('tabular-nums');
  });

  it('renders EmptyState with terminal code and description', () => {
    render(
      <EmptyState
        code="LEDGER_EMPTY"
        title="No records yet"
        description="Start by adding an entry."
      />,
    );
    expect(screen.getByText('LEDGER_EMPTY')).toBeInTheDocument();
    expect(screen.getByText('No records yet')).toBeInTheDocument();
  });

  it('renders TransactionRow with description, account, category, and formatted INR amount', () => {
    const tx: TransactionDTO = {
      id: '507f1f77bcf86cd799439011',
      type: 'expense',
      amountPaise: 45050,
      date: '2026-12-17T06:30:00.000Z',
      accountId: '507f1f77bcf86cd799439012',
      accountName: 'HDFC Savings',
      categoryName: 'Food',
      categoryColor: '#F97316',
      description: 'Filter coffee & dosa',
      isReversed: false,
      createdAt: '2026-12-17T06:30:00.000Z',
      updatedAt: '2026-12-17T06:30:00.000Z',
    };

    render(<TransactionRow tx={tx} />);
    expect(screen.getByText('Filter coffee & dosa')).toBeInTheDocument();
    expect(screen.getByText('HDFC Savings')).toBeInTheDocument();
    expect(screen.getByText('Food')).toBeInTheDocument();
    expect(screen.getByText('-₹450.50')).toBeInTheDocument();
  });
});
