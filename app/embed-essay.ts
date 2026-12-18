import { PAGE_QUERY, pictureHtml, pictureSummary, stepWords } from '../explain/internal.ts';
import type { ExplainerClass, Settings } from '../explain/index.ts';
import { storyIndices } from './embed-steps.ts';
import { comparison, element, illustration, type Reading } from './embed-compare.ts';
import { Lru } from './embed-lru.ts';
import { canonicalJson } from '../src/internal.ts';
import { chromeFor, descriptionsLang } from './embed-strings.ts';


// "mode" can already name a scenario parameter in an author's scene.
export const essayKey = (source: ExplainerClass) =>
  source.settings?.some(s => s.id === 'mode') ? 'rayner.mode' : 'mode';

/** Read the same recorded scenario straight through. Never rerun the model per illustration. */
export function mountEssay(root: HTMLElement, source: ExplainerClass, values: Settings,
  recorded: Reading, notice: string, record: (values: Settings) => Promise<Reading>) {
  const {trace, drawings} = recorded;
  const recent = new Lru<string, Promise<Reading>>(2);
  function load(next: Settings) {
    const key = canonicalJson(next);
    const found = recent.get(key);
    if (found) return found;
    const reading = record(next);
    recent.set(key,reading);
    return reading;
  }
  const lang=source.meta?.lang ?? 'en', t=chromeFor(lang);
  const page = new URL(location.href);
  const requested = page.searchParams.get(PAGE_QUERY.step);
  const key = essayKey(source);
  page.searchParams.delete(key);
  for (const [id,value] of Object.entries(values)) page.searchParams.set(id,value);
  function link(label: string, step?: string) {
    const a = element('a',label);
    const url = new URL(page);
    // The original live log or in-between frame belongs only to its own stop.
    if (step && requested !== step) {
      for(const name of [PAGE_QUERY.sent,PAGE_QUERY.frame,PAGE_QUERY.move]) url.searchParams.delete(name);
      url.searchParams.set(PAGE_QUERY.step,step);
    }
    a.href=url.href;
    return a;
  }
  const article = element('article');
  article.className='essay';
  const header=element('header');
  header.append(element('h1',root.querySelector('h1')?.textContent ?? source.meta?.title),link(t.openPlayer));
  article.append(header);
  if (notice) article.append(element('p',notice));
  for(const setting of source.settings ?? []) {
    const choices=element('div');
    choices.className='essay-settings';
    choices.append(element('strong',setting.label));
    for(const option of setting.options) {
      if(option.value===values[setting.id]) {
        const chosen=element('span',option.label);
        chosen.setAttribute('aria-current','true');
        choices.append(chosen);
      } else {
        const a=link(option.label), target=new URL(a.href);
        target.searchParams.set(key,'essay');
        target.searchParams.set(setting.id,option.value);
        for(const name of [PAGE_QUERY.sent,PAGE_QUERY.frame,PAGE_QUERY.move]) target.searchParams.delete(name);
        a.href=target.href;
        choices.append(a);
      }
    }
    article.append(choices);
  }
  const main=new Set(storyIndices(trace.steps));
  const extra=element('details');
  extra.append(element('summary',t.details));
  const signal=new AbortController().signal;
  let target: HTMLElement | undefined;
  for(const [i,step] of trace.steps.entries()) {
    const words=stepWords(step), section=element('section');
    section.dataset.step=step.step;
    const text=element('div');
    text.append(element('h2',words.title));
    for(const p of (words.caption || words.line).split(/\n\s*\n/)) if(p) text.append(element('p',p));
    const figure=element('figure'), image=element('div');
    const drawing=drawings.get(step.step)!;
    illustration(image,signal).rest(drawing);
    image.setAttribute('role','img');
    image.setAttribute('aria-label',pictureSummary(step.derived) || words.line || words.title);
    const more=element('figcaption');
    const description=pictureHtml(step.derived);
    if(description) {
      const details=element('details'), content=element('div');
      content.lang=descriptionsLang(lang) ?? lang;
      content.innerHTML=description;
      details.append(element('summary',t.picture),content);
      more.append(details);
    }
    const open=link(t.openPlayer,step.step);
    open.setAttribute('aria-label',t.openPlayer+' · '+words.title);
    more.append(open);
    figure.append(image,more);
    section.append(text,figure);
    const local = new URL(open.href);
    for (const key of [PAGE_QUERY.sent,PAGE_QUERY.frame,PAGE_QUERY.move]) local.searchParams.delete(key);
    const panel = comparison(t,recorded,step,values,load,local);
    if (panel) section.append(panel);
    const primary=main.has(i);
    (primary?article:extra).append(section);
    if(step.step===requested) {
      if(!primary)extra.open=true;
      target=section;
    }
  }
  if(extra.childElementCount>1)article.append(extra);
  const sources=root.querySelector('.sources');
  if(sources)article.append(sources);
  root.replaceChildren(article);
  root.classList.remove('loading');
  if(target && target!==article.querySelector('section')) target.scrollIntoView({block:'start'});
}
