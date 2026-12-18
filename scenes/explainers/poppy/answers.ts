// The answers to the script's reader questions, computed from the model: rayner check holds script.md's to these.
import { storyStates } from '../lib/poppy-kit.ts';
import { AGENT, COMPANY, OPERATIONS, SID, STORY, USER_IDS, agentRequest, answer, next, start } from './model.ts';
import type { Answer, PoppyEvent, Scope, World } from './model.ts';

const play = (approves: readonly Scope[], events: readonly PoppyEvent[]): World =>
  storyStates(start(approves), ['discover', ...events.filter(e => e !== 'discover')], next).at(-1)!;
const answered = (w: World): Answer => {
  if (w.last?.kind !== 'request') throw new Error('the last exchange was not a request');
  return w.last.answer;
};
const say = (a: Answer) => `${a.status}${a.error ? ` ${a.error}` : ''}${a.needs ? `, naming ${a.needs}` : ''}`;

const readOnly: readonly Scope[] = ['orders:read'];
/** Question 2's request: the agent's genuine signed-in request for the order, sent to the exchange URL instead. */
const moved = () => {
  const genuine = agentRequest(play(['orders:read', 'orders:write'], ['sign-in']), 'order');
  return answer({ ...genuine, method: OPERATIONS.exchange.method, url: OPERATIONS.exchange.url });
};
const signedOut = () => play(['orders:read', 'orders:write'], [...STORY]);

export const questions = {
  1: () =>
    `The exchange gets ${say(answered(play(readOnly, ['sign-in', 'exchange'])))}; the order gets ${say(answer(agentRequest(play(readOnly, ['sign-in']), 'order')))}. One token covers both requests. Each has its own Session header because the method and URL differ. The token permits the read and lacks write access.`,
  2: () => `${say(moved())}: ${moved().reason}. A Session header is signed for one request, so it cannot be moved to another.`,
  3: () => {
    const w = signedOut();
    return `${say(answer(agentRequest(w, 'order')))}. The Company still knows ${AGENT.name}, User ID ${USER_IDS[COMPANY.domain]} and Session ${SID} with its cart: sign-out ended account access, not the Session.`;
  },
  4: () =>
    `Comparing User IDs will not identify you. Here example.com sees ${USER_IDS['example.com']} and shoes.example sees ${USER_IDS['shoes.example']}, two unrelated pseudonyms. This says nothing about other identifying data you may share.`,
};
