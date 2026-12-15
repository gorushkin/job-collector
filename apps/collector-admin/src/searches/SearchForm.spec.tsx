import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SearchForm } from './SearchForm';
import type { Search } from './api';

const saved: Search = {
  id: 'bd96d718-15f4-4ed1-9cfd-3923d379f149',
  name: 'Frontend',
  description: 'React roles',
  intervalSeconds: 900,
  enabled: true,
  filters: {
    text: 'React', excluded_text: 'Intern', area: '26', professional_role: '96',
    search_field: ['name', 'description'], experience: ['between1And3'],
    work_format: ['REMOTE'], search_period: '3', order_by: 'publication_time',
  },
  createdAt: '2026-12-15T10:00:00.000Z',
  updatedAt: '2026-12-15T10:00:00.000Z',
  lastRun: null,
};

describe('search form', () => {
  it('keeps invalid required values and does not submit', async () => {
    const onSave = vi.fn();
    render(<SearchForm saving={false} serverError={null} onSave={onSave} onCancel={() => {}} />);

    await userEvent.click(screen.getByRole('button', { name: 'Сохранить' }));

    expect(screen.getByText('Укажите название')).toBeInTheDocument();
    expect(screen.getByText('Укажите текст поиска')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('prefills all filters and sends a complete replacement filters object', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<SearchForm search={saved} saving={false} serverError={null} onSave={onSave} onCancel={() => {}} />);

    expect(screen.getByRole('textbox', { name: 'Название поиска' })).toHaveValue('Frontend');
    expect(screen.getByRole('textbox', { name: 'Текст поиска' })).toHaveValue('React');
    expect(screen.getByRole('checkbox', { name: 'Удалённо' })).toBeChecked();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Офис' }));
    await userEvent.click(screen.getByRole('button', { name: 'Сохранить' }));

    expect(onSave).toHaveBeenCalledWith({
      name: 'Frontend', description: 'React roles', intervalSeconds: 900,
      filters: {
        text: 'React', excluded_text: 'Intern', area: '26', professional_role: '96',
        search_field: ['name', 'description'], experience: ['between1And3'],
        work_format: ['REMOTE', 'ON_SITE'], search_period: '3', order_by: 'publication_time',
      },
    });
  });
});
