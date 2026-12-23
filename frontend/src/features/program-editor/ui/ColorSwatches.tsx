import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Swatch } from '../lib/palette';

interface ColorSwatchesProps {
  colors: readonly Swatch[];
  value?: string | null;
  onPick: (color: string) => void;
  /** Called while a custom colour is being chosen. */
  onCustom: (color: string) => void;
}

const same = (a?: string | null, b?: string) => a?.toLowerCase() === b?.toLowerCase();

export function ColorSwatches({ colors, value, onPick, onCustom }: ColorSwatchesProps) {
  const { t } = useTranslation();
  return (
    <div>
      <div className="grid w-max grid-cols-8 gap-1.5">
        {colors.map((color) => {
          const selected = same(value, color.value);
          return (
            <button
              key={color.name}
              type="button"
              aria-label={t(`programEditor.colors.${color.name}`)}
              title={t(`programEditor.colors.${color.name}`)}
              aria-pressed={selected}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onPick(color.value)}
              className="flex h-7 w-7 items-center justify-center rounded-md border border-black/10"
              style={{ backgroundColor: color.value }}
            >
              {selected && <Check className="h-4 w-4 rounded-full bg-white p-0.5 text-ink" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      <label className="mt-3 flex w-max cursor-pointer items-center gap-2 text-sm text-body">
        <input
          type="color"
          value={/^#[0-9a-f]{6}$/i.test(value ?? '') ? value! : colors[0].value}
          onChange={(event) => onCustom(event.target.value)}
          className="h-7 w-9 cursor-pointer rounded border border-neutral-300 bg-surface p-0.5"
        />
        {t('programEditor.colors.custom')}
      </label>
    </div>
  );
}
