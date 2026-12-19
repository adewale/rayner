import type { ExplainerClass, Settings } from '../explain/index.ts';
import { PAGE_QUERY, pictureSummary, stepWords } from '../explain/internal.ts';
import { sampler } from './embed-sample.ts';
import type { Chrome } from './embed-strings.ts';
import type { PlayerStep, PlayerTrace } from './embed-trace.ts';
import { ReaderSink, type restingDrawing } from './embed-zoom.ts';

export type Reading = {
  Scene: ExplainerClass;
  trace: PlayerTrace;
  drawings: Map<string, ReturnType<typeof restingDrawing>>;
};

export function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '') {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  return el;
}
export function illustration(image: HTMLElement, signal: AbortSignal) {
  return new ReaderSink(image, { realtime: false }, box => box, signal, () => true);
}

/** Keep the authored illustration. Each comparison owns only its selection. */
export function comparison(t: Chrome, original: Reading, step: PlayerStep, values: Settings,
  load: (values: Settings) => Promise<Reading>, url: URL) {
  const { Scene, trace } = original;
  const extent = Number(step.meta.raynerMoveCount || step.meta.motionFrames || 0);
  const panel = element('details'), toggle = element('summary', extent > 1 ? t.explore : t.compare);
  panel.className = 'comparison';
  if (extent <= 1 && trace.steps.length < 2 && !Scene.settings?.some(s => s.options.length > 1)) return;
  panel.append(toggle);
  // Build option lists only for figures the reader chooses to open.
  panel.ontoggle = () => {
    if (!panel.open) return;
    panel.ontoggle = null;
    activate();
  };
  return panel;

  function activate() {
    const select = element('select'), controls = element('div'), output = element('div'), info = element('div');
    const status = element('div'), open = element('a', t.openPlayer);
    select.setAttribute('aria-label', t.compare + ' · ' + stepWords(step).title);
    status.setAttribute('role','status');
    controls.className = 'experiments';
    output.className = 'alternative';
    info.className = 'comparison-copy';
    const choices: (() => Promise<void> | void)[] = [];
    function choice(label: string, show: typeof choices[number]) {
      select.add(new Option(label, String(choices.length)));
      choices.push(show);
    }
    let task = new AbortController();
    function fresh() {
      task.abort();
      task = new AbortController();
      return task.signal;
    }
    function failure(error: unknown) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      status.textContent = t.scenarioFailed;
      console.error(error);
    }
    function commit(image: HTMLElement, description: string, target: URL, message = description) {
      image.setAttribute('role', 'img');
      image.setAttribute('aria-label', description);
      output.replaceChildren(image);
      status.textContent = message;
      open.href = target.href;
      open.hidden = false;
    }
    function rest(reading: Reading, id: string, settings: Settings) {
      const other = reading.trace.steps.find(s => s.step === id);
      if (!other) { status.textContent = t.missingStep; return; }
      const words = stepWords(other), image = element('div'), target = new URL(url);
      for (const [key,value] of Object.entries(settings)) target.searchParams.set(key,value);
      target.searchParams.set(PAGE_QUERY.step,id);
      illustration(image,task.signal).rest(reading.drawings.get(id)!);
      commit(image, pictureSummary(other.derived) || words.title, target, words.title);
      info.replaceChildren();
      for (const p of (words.caption || words.line).split(/\n\s*\n/)) if (p) info.append(element('p',p));
    }
    if (extent > 1) choice(t.betweenStops, () => {
      const range = element('input'), sample = sampler(Scene,step);
      range.type = 'range';
      range.min = '1';
      range.max = String(extent);
      range.value = String(Math.ceil(extent/2));
      range.setAttribute('aria-label',t.betweenStops);
      controls.append(range);
      async function render() {
        const signal = fresh(), offset = Number(range.value);
        if (offset === extent) { rest(original,step.step,values); return; }
        info.replaceChildren();
        const scene = await sample(offset);
        if (signal.aborted) return;
        const image = element('div'), target = new URL(url);
        await illustration(image,signal).frame(scene,0);
        if (signal.aborted) return;
        target.searchParams.set(step.meta.raynerMoveCount ? PAGE_QUERY.move : PAGE_QUERY.frame, String(offset));
        commit(image, pictureSummary(scene.derivedJson()) || t.betweenStops, target);
      }
      range.oninput = () => void render().catch(failure);
      return render();
    });
    for (const setting of Scene.settings ?? []) {
      const initial = setting.options.find(o => o.value === values[setting.id]);
      for (const opt of setting.options) if (opt !== initial) {
        choice(setting.label + ' · ' + initial?.label + ' → ' + opt.label, async () => {
          const signal = task.signal, settings = {...values,[setting.id]:opt.value};
          const other = await load(settings);
          if (!signal.aborted) rest(other,step.step,settings);
        });
      }
    }
    // Offer the neighbouring cause first, never silently match different steps by position.
    const here = trace.steps.indexOf(step);
    const others = trace.steps.filter(s => s !== step);
    if (here > 1) others.unshift(...others.splice(here - 1,1));
    for (const other of others) {
      choice(t.otherStep + ' · ' + stepWords(other).title, () => rest(original,other.step,values));
    }
    async function change() {
      fresh();
      controls.removeAttribute('aria-busy');
      for (const area of [controls, output, status, info]) area.replaceChildren();
      open.hidden = true;
      await choices[select.selectedIndex]!();
    }
    select.onchange = () => void change().catch(failure);
    panel.append(select,controls,output,status,info,open);
    void change().catch(failure);
  }
}
