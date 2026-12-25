// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Button } from '@/components/ui/button';
import { DayOfMonthSelect, FieldLabel, Input } from '@/components/ui/input';
import { validateCalendarInput } from '@/components/ui/date-calendar';
import { MoneyDisplay } from '@/components/ui/money-display';
import { EmptyState } from '@/components/ui/states';
import { TransactionRow } from '@/components/ui/transaction-row';
import type { TransactionDTO } from '@/types/finance';

describe('KAASU Reusable UI Components', () => {
  it('opens the native calendar when the date field is clicked and preserves ISO form data', () => {
    const { container } = render(
      <form>
        <FieldLabel htmlFor="entry-date">Entry date</FieldLabel>
        <Input
          id="entry-date"
          name="date"
          type="date"
          defaultValue="2026-12-25"
          required
          max="2026-12-31"
        />
      </form>,
    );
    const input = screen.getByLabelText('Entry date') as HTMLInputElement;
    const open = vi.fn();
    Object.defineProperty(input, 'showPicker', { value: open });
    fireEvent.click(input);
    expect(open).toHaveBeenCalledOnce();
    expect(input).toHaveAttribute('type', 'date');
    expect(input).toBeRequired();
    expect(new FormData(container.querySelector('form')!).get('date')).toBe('2026-12-25');
    fireEvent.change(input, { target: { value: '2026-12-31' } });
    expect(new FormData(container.querySelector('form')!).get('date')).toBe('2026-12-31');
  });

  it('keeps optional dates clearable and does not invoke a picker for read-only dates', () => {
    const { container } = render(
      <form>
        <Input aria-label="Optional date" name="date" type="date" defaultValue="2026-12-25" />
        <Input aria-label="Read only date" type="date" readOnly />
      </form>,
    );
    const optional = screen.getByLabelText('Optional date') as HTMLInputElement;
    const readonly = screen.getByLabelText('Read only date') as HTMLInputElement;
    const open = vi.fn();
    Object.defineProperty(readonly, 'showPicker', { value: open });
    fireEvent.click(readonly);
    expect(open).not.toHaveBeenCalled();
    fireEvent.change(optional, { target: { value: '' } });
    expect(new FormData(container.querySelector('form')!).get('date')).toBe('');
  });

  it('uses the fallback calendar when a platform cannot show its native picker', () => {
    const changed = vi.fn();
    render(
      <Input aria-label="Fallback date" type="date" defaultValue="2026-12-24" onChange={changed} />,
    );
    const input = screen.getByLabelText('Fallback date') as HTMLInputElement;
    Object.defineProperty(input, 'showPicker', {
      value: () => {
        throw new Error('Native picker unavailable');
      },
    });
    fireEvent.click(input);
    expect(screen.getByRole('group', { name: 'Date calendar' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '25 December 2026' }));
    expect(input.value).toBe('2026-12-25');
    expect(changed).toHaveBeenCalled();
    expect(screen.queryByRole('group', { name: 'Date calendar' })).not.toBeInTheDocument();
  });

  it('validates an older browser text fallback against real calendar dates and bounds', () => {
    const input = document.createElement('input');
    input.setAttribute('min', '2026-01-01');
    input.setAttribute('max', '2026-12-31');
    for (const value of ['2026-02-30', '2027-01-01', 'invalid']) {
      input.value = value;
      validateCalendarInput(input);
      expect(input.validity.valid).toBe(false);
    }
    input.value = '2026-12-25';
    validateCalendarInput(input);
    expect(input.validity.valid).toBe(true);
  });

  it('selects only recurring day numbers, with an optional unset value', () => {
    const { container } = render(
      <form>
        <DayOfMonthSelect aria-label="Payment day" name="dueDay" defaultValue={15} />
      </form>,
    );
    const select = screen.getByRole('combobox', { name: 'Payment day' });
    expect(screen.getAllByRole('option')).toHaveLength(32);
    expect(new FormData(container.querySelector('form')!).get('dueDay')).toBe('15');
    fireEvent.change(select, { target: { value: '31' } });
    expect(new FormData(container.querySelector('form')!).get('dueDay')).toBe('31');
    fireEvent.change(select, { target: { value: '' } });
    expect(new FormData(container.querySelector('form')!).get('dueDay')).toBe('');
  });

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
