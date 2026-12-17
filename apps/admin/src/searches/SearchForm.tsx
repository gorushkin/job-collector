import { useState, type FormEvent } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { Search, SearchFilters, SearchInput } from './api';

type MultipleFilter = 'search_field' | 'experience' | 'work_format';
type FormValues = {
  name: string;
  description: string;
  intervalSeconds: string;
  text: string;
  excluded_text: string;
  area: string;
  professional_role: string;
  search_field: string[];
  experience: string[];
  work_format: string[];
  search_period: string;
  order_by: string;
};

const multipleOptions: Array<{
  key: MultipleFilter;
  label: string;
  options: Array<[string, string]>;
}> = [
  {
    key: 'search_field', label: 'Искать в полях',
    options: [['name', 'Название'], ['company_name', 'Компания'], ['description', 'Описание']],
  },
  {
    key: 'experience', label: 'Опыт',
    options: [['noExperience', 'Без опыта'], ['between1And3', '1–3 года'], ['between3And6', '3–6 лет'], ['moreThan6', 'Более 6 лет']],
  },
  {
    key: 'work_format', label: 'Формат работы',
    options: [['ON_SITE', 'Офис'], ['REMOTE', 'Удалённо'], ['HYBRID', 'Гибрид'], ['FIELD_WORK', 'Разъездная работа']],
  },
];

export function valuesFromSearch(search?: Search): FormValues {
  return {
    name: search?.name ?? '',
    description: search?.description ?? '',
    intervalSeconds: String(search?.intervalSeconds ?? 900),
    text: search?.filters.text ?? '',
    excluded_text: search?.filters.excluded_text ?? '',
    area: search?.filters.area ?? '',
    professional_role: search?.filters.professional_role ?? '',
    search_field: [...(search?.filters.search_field ?? [])],
    experience: [...(search?.filters.experience ?? [])],
    work_format: [...(search?.filters.work_format ?? [])],
    search_period: search?.filters.search_period ?? '',
    order_by: search?.filters.order_by ?? '',
  };
}

export function validateValues(values: FormValues): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!values.name.trim()) errors.name = 'Укажите название';
  if (!values.text.trim()) errors.text = 'Укажите текст поиска';
  if (!/^[1-9]\d*$/.test(values.intervalSeconds) || Number(values.intervalSeconds) > 2147483647) {
    errors.intervalSeconds = 'Укажите положительный интервал в секундах';
  }
  for (const key of ['area', 'professional_role'] as const) {
    if (values[key].trim() && !/^[1-9]\d*$/.test(values[key].trim())) {
      errors[key] = 'Укажите положительный числовой ID';
    }
  }
  return errors;
}

export function inputFromValues(values: FormValues): SearchInput {
  const filters: SearchFilters = {
    text: values.text.trim(),
    search_field: values.search_field as SearchFilters['search_field'],
    experience: values.experience as SearchFilters['experience'],
    work_format: values.work_format as SearchFilters['work_format'],
  };
  if (values.excluded_text.trim()) filters.excluded_text = values.excluded_text.trim();
  if (values.area.trim()) filters.area = values.area.trim();
  if (values.professional_role.trim()) filters.professional_role = values.professional_role.trim();
  if (values.search_period) filters.search_period = values.search_period as SearchFilters['search_period'];
  if (values.order_by) filters.order_by = 'publication_time';

  return {
    name: values.name.trim(),
    description: values.description.trim() || null,
    intervalSeconds: Number(values.intervalSeconds),
    filters,
  };
}

interface SearchFormProps {
  search?: Search;
  saving: boolean;
  serverError: string | null;
  onSave: (input: SearchInput) => Promise<void>;
  onCancel: () => void;
}

export function SearchForm({ search, saving, serverError, onSave, onCancel }: SearchFormProps) {
  const [values, setValues] = useState(() => valuesFromSearch(search));
  const [errors, setErrors] = useState<Record<string, string>>({});

  const setField = (field: keyof FormValues, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: '' }));
  };
  const toggleMultiple = (field: MultipleFilter, value: string, checked: boolean) => {
    setValues((current) => ({
      ...current,
      [field]: checked ? [...current[field], value] : current[field].filter((item) => item !== value),
    }));
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validateValues(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length === 0) void onSave(inputFromValues(values));
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="search-name">Название поиска</Label>
          <Input id="search-name" value={values.name} onChange={(event) => setField('name', event.target.value)} aria-invalid={Boolean(errors.name)} />
          {errors.name && <p role="alert" className="text-sm text-destructive">{errors.name}</p>}
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="search-description">Описание</Label>
          <Textarea id="search-description" value={values.description} onChange={(event) => setField('description', event.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="search-interval">Интервал, секунд</Label>
          <Input id="search-interval" inputMode="numeric" value={values.intervalSeconds} onChange={(event) => setField('intervalSeconds', event.target.value)} aria-invalid={Boolean(errors.intervalSeconds)} />
          {errors.intervalSeconds && <p role="alert" className="text-sm text-destructive">{errors.intervalSeconds}</p>}
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="search-text">Текст поиска</Label>
          <Input id="search-text" value={values.text} onChange={(event) => setField('text', event.target.value)} aria-invalid={Boolean(errors.text)} />
          {errors.text && <p role="alert" className="text-sm text-destructive">{errors.text}</p>}
        </div>
      </div>

      <details className="rounded-lg border p-4" open={Boolean(search)}>
        <summary className="cursor-pointer font-medium">Дополнительные фильтры</summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="excluded-text">Исключить слова</Label>
            <Input id="excluded-text" value={values.excluded_text} onChange={(event) => setField('excluded_text', event.target.value)} />
          </div>
          {([['area', 'Регион HH'], ['professional_role', 'Профессиональная роль HH']] as const).map(([field, label]) => (
            <div className="space-y-1.5" key={field}>
              <Label htmlFor={field}>{label} (ID)</Label>
              <Input id={field} inputMode="numeric" value={values[field]} onChange={(event) => setField(field, event.target.value)} aria-invalid={Boolean(errors[field])} />
              {errors[field] && <p role="alert" className="text-sm text-destructive">{errors[field]}</p>}
            </div>
          ))}
          {multipleOptions.map((group) => (
            <fieldset key={group.key} className="space-y-2 sm:col-span-2">
              <legend className="text-sm font-medium">{group.label}</legend>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {group.options.map(([value, label]) => (
                  <div key={value} className="flex items-center gap-2">
                    <Checkbox id={`${group.key}-${value}`} checked={values[group.key].includes(value)} onCheckedChange={(checked) => toggleMultiple(group.key, value, checked)} />
                    <Label htmlFor={`${group.key}-${value}`}>{label}</Label>
                  </div>
                ))}
              </div>
            </fieldset>
          ))}
          <div className="space-y-1.5">
            <Label htmlFor="search-period">Период публикации</Label>
            <select id="search-period" className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={values.search_period} onChange={(event) => setField('search_period', event.target.value)}>
              <option value="">Любой</option><option value="0">За всё время</option><option value="1">1 день</option><option value="3">3 дня</option><option value="7">7 дней</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="order-by">Сортировка</Label>
            <select id="order-by" className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={values.order_by} onChange={(event) => setField('order_by', event.target.value)}>
              <option value="">По умолчанию</option><option value="publication_time">По дате публикации</option>
            </select>
          </div>
        </div>
      </details>

      {serverError && <Alert variant="destructive" role="alert"><AlertDescription>{serverError}</AlertDescription></Alert>}
      <div className="flex justify-end gap-2 border-t pt-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>Отмена</Button>
        <Button type="submit" disabled={saving}>{saving ? 'Сохранение…' : 'Сохранить'}</Button>
      </div>
    </form>
  );
}
