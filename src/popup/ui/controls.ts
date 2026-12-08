// Small accessible form controls shared by Settings and the first-run screen.

import { t, type MsgKey } from '@/shared/i18n';
import { A11Y_FLAGS, FONT_SIZES, type A11yFlag, type A11ySettings, type FontSize } from '@/shared/settings';
import { arrowStep, el } from './dom';

let uid = 0;
const nextId = (p: string) => `${p}-${++uid}`;

/**
 * Radio group rendered as a segmented control (WAI-ARIA radio pattern):
 * one tab stop, arrow keys move and select, Home/End jump to the ends.
 */
export function segmented<T extends string>(
  label: string,
  options: ReadonlyArray<{ value: T; label: string }>,
  value: T,
  onChange: (v: T) => void,
): HTMLElement {
  const group = el('div', 'segmented');
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', label);
  const buttons: HTMLButtonElement[] = [];

  const select = (v: T, focus = false) => {
    for (const b of buttons) {
      const on = b.dataset.value === v;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
      if (on && focus) b.focus();
    }
  };

  for (const o of options) {
    const b = el('button', null, o.label);
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.dataset.value = o.value;
    b.addEventListener('click', () => {
      select(o.value);
      onChange(o.value);
    });
    buttons.push(b);
  }

  group.addEventListener('keydown', e => {
    const i = buttons.findIndex(b => b === document.activeElement);
    if (i < 0) return;
    const last = buttons.length - 1;
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : arrowStep(e.key);
    const j =
      step === 1 ? (i === last ? 0 : i + 1)
      : step === -1 ? (i === 0 ? last : i - 1)
      : e.key === 'Home' ? 0
      : e.key === 'End' ? last
      : -1;
    if (j < 0) return;
    e.preventDefault();
    const v = buttons[j]!.dataset.value as T;
    select(v, true);
    onChange(v);
  });

  group.append(...buttons);
  select(value);
  return group;
}

/** Labelled row: visible label + control, wired with aria-labelledby. */
export function fieldRow(label: string, control: HTMLElement): HTMLElement {
  const row = el('div', 'addrow');
  const id = nextId('lbl');
  const span = el('span', 'label', label);
  span.id = id;
  control.setAttribute('aria-labelledby', id);
  row.append(span, control);
  return row;
}

/** Native checkbox exposed as a switch, with a visible description. */
export function switchRow(label: string, hint: string, checked: boolean, onChange: (v: boolean) => void): HTMLElement {
  const id = nextId('sw');
  const row = el('label', 'switch');
  row.htmlFor = id;
  const input = el('input');
  input.type = 'checkbox';
  input.id = id;
  input.checked = checked;
  input.setAttribute('role', 'switch');
  const text = el('span', 'switch-text');
  const hintEl = el('span', 'hint', hint);
  hintEl.id = id + '-hint';
  input.setAttribute('aria-describedby', hintEl.id);
  text.append(el('span', 'switch-label', label), hintEl);
  input.addEventListener('change', () => onChange(input.checked));
  row.append(input, el('span', 'switch-track'), text);
  return row;
}

const FONT_LABELS: Record<FontSize, MsgKey> = {
  normal: 'a11y.sizeNormal',
  large: 'a11y.sizeLarge',
  xlarge: 'a11y.sizeXLarge',
};

const FLAG_TEXT: Record<A11yFlag, [MsgKey, MsgKey]> = {
  highContrast: ['a11y.highContrast', 'a11y.highContrastHint'],
  reduceMotion: ['a11y.reduceMotion', 'a11y.reduceMotionHint'],
  textSpacing: ['a11y.textSpacing', 'a11y.textSpacingHint'],
  strongFocus: ['a11y.strongFocus', 'a11y.strongFocusHint'],
  underlineLinks: ['a11y.underlineLinks', 'a11y.underlineLinksHint'],
};

/** The full set of accessibility controls. `onChange` gets a partial update for each user action. */
export function a11yControls(current: A11ySettings, onChange: (patch: Partial<A11ySettings>) => void): HTMLElement {
  const box = el('div', 'a11y-controls');
  box.append(
    fieldRow(
      t('a11y.textSize'),
      segmented(
        t('a11y.textSize'),
        FONT_SIZES.map(v => ({ value: v, label: t(FONT_LABELS[v]) })),
        current.fontSize,
        fontSize => onChange({ fontSize }),
      ),
    ),
  );
  for (const f of A11Y_FLAGS) {
    const [label, hint] = FLAG_TEXT[f];
    box.append(switchRow(t(label), t(hint), current[f], v => onChange({ [f]: v })));
  }
  box.append(el('p', 'hint', t('a11y.keyboardHint')));
  return box;
}
