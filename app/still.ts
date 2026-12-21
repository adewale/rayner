// The still page's script: a reader steps through pictures drawn at build time
// (tools/lib/explain-still.ts). There is no engine, no motion and no reader experiment, only
// the resting picture, caption and description of each step, a choice of scenario, links to a
// step, the keyboard, and the host API the player has (app/embed-protocol.ts).
import { connectHost, reportHeight, STEP_TYPE } from './embed-protocol.ts';
import { PAGE_QUERY } from '../explain/internal.ts';

/** One step as the build wrote it: its picture is the template at `svg`. */
export interface StillStep {
  step: string;
  title: string;
  caption: string;
  /** The picture's description, for a screen reader. */
  picture: string;
  /** "Step 2 of 3: title", in the page's language. */
  place: string;
  svg: number;
}
export interface StillSetting {
  id: string;
  label: string;
  default: string;
  options: readonly { value: string; label: string }[];
}
export interface StillData {
  settings: StillSetting[];
  scenarios: { values: Record<string, string>; steps: StillStep[] }[];
}

const root = document.getElementById('content')!;
const data = JSON.parse(document.getElementById('still-data')!.textContent!) as StillData;
const pictures = [...document.querySelectorAll<HTMLTemplateElement>('template[data-picture]')];
const stage = root.querySelector<HTMLElement>('.stage')!,
  caption = root.querySelector<HTMLElement>('.caption')!,
  place = root.querySelector<HTMLElement>('.place')!,
  previous = root.querySelector<HTMLButtonElement>('button.previous')!,
  next = root.querySelector<HTMLButtonElement>('button.next')!,
  list = root.querySelector<HTMLOListElement>('ol.steps')!,
  selects = [...root.querySelectorAll<HTMLSelectElement>('select[data-setting]')];

const values: Record<string, string> = Object.fromEntries(data.settings.map((s) => [s.id, s.default]));
const scenarioOf = () => Math.max(0, data.scenarios.findIndex((s) => data.settings.every((d) => s.values[d.id] === values[d.id])));
let scenario = 0, index = 0;
/** The steps the list shows buttons for. */
let listed: StillStep[] | undefined;

/** Take each known setting and step from a query or a host's request; ignore anything else. */
function adopt(settings: Record<string, string | null | undefined>, step: string | null | undefined): void {
  for (const setting of data.settings) {
    const value = settings[setting.id];
    if (value != null && setting.options.some((o) => o.value === value)) values[setting.id] = value;
  }
  scenario = scenarioOf();
  const steps = data.scenarios[scenario]!.steps;
  if (step != null) {
    const found = steps.findIndex((s) => s.step === step);
    if (found >= 0) index = found;
  }
  index = Math.min(index, steps.length - 1);
}

const report = connectHost(({ step, settings }) => {
  adopt(settings ?? {}, step);
  show();
});

function show(): void {
  const steps = data.scenarios[scenario]!.steps, current = steps[index]!;
  stage.replaceChildren(pictures[current.svg]!.content.cloneNode(true));
  stage.setAttribute('aria-label', current.picture);
  caption.replaceChildren(...current.caption.split(/\n{2,}/).map((text) => Object.assign(document.createElement('p'), { textContent: text })));
  place.textContent = current.place;
  // A button that is disabled while it has focus drops it to the page body, so focus moves to the
  // other one first: a keyboard reader who presses Next to the last step stays on the controls.
  const focused = document.activeElement;
  previous.disabled = index === 0;
  next.disabled = index === steps.length - 1;
  if (focused === next && next.disabled && !previous.disabled) previous.focus();
  else if (focused === previous && previous.disabled && !next.disabled) next.focus();
  // The list is rebuilt only for another scenario's steps, so the step button a reader chose keeps focus.
  if (listed !== steps) {
    listed = steps;
    list.replaceChildren(...steps.map((s, i) => {
      const button = Object.assign(document.createElement('button'), { type: 'button', textContent: s.title || s.step });
      button.addEventListener('click', () => go(i));
      const item = document.createElement('li');
      item.append(button);
      return item;
    }));
  }
  list.querySelectorAll('button').forEach((button, i) => {
    if (i === index) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  });
  for (const select of selects) select.value = values[select.dataset.setting!]!;
  // The address names the step and the scenario, as the player's does, so a copied link opens here.
  try {
    const url = new URL(location.href);
    for (const [key, value] of Object.entries(values)) url.searchParams.set(key, value);
    url.searchParams.set(PAGE_QUERY.step, current.step);
    history.replaceState(null, '', url);
  } catch { /* an address the browser will not rewrite, such as some file: URLs */ }
  report({ step: current.step, index, total: steps.length, settings: { ...values } });
  document.dispatchEvent(new Event(STEP_TYPE));
}

function go(i: number): void {
  const steps = data.scenarios[scenario]!.steps;
  index = Math.max(0, Math.min(steps.length - 1, i));
  show();
}

const query = new URLSearchParams(location.search);
adopt(Object.fromEntries(data.settings.map((s) => [s.id, query.get(s.id)])), query.get(PAGE_QUERY.step));
previous.addEventListener('click', () => go(index - 1));
next.addEventListener('click', () => go(index + 1));
for (const select of selects)
  select.addEventListener('change', () => {
    // Another scenario keeps the step by name where it has one.
    const step = data.scenarios[scenario]!.steps[index]!.step;
    adopt({ [select.dataset.setting!]: select.value }, step);
    show();
  });
document.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || (event.target as Element | null)?.closest('select, input, textarea')) return;
  const to = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: Infinity }[event.key];
  if (to === undefined) return;
  event.preventDefault();
  go(to);
});
for (const hidden of root.querySelectorAll<HTMLElement>('[data-interactive]')) hidden.hidden = false;
reportHeight(root);
show();
root.dataset.ready = 'true';
