// The answers to the script's reader questions, computed from the model: rayner check holds script.md's to these.
import { storyStates } from '../lib/poppy-kit.ts';
import { AGENT, THIEF } from '../poppy/model.ts';
import {
  CARDS, LOOKALIKE, ORGANIZATION, SWAPPED, assertionOf, checkResponse, deviceLink, isRejected, next, refresh, start, whatTheCompanySees,
} from './model.ts';
const reason = (value: unknown) => {
  if (!isRejected(value)) throw new Error('expected the check to reject');
  return value;
};

/** Question 1: you approve only orders:read; the token response, then the agent asking again. */
const fewer = () => {
  const first = storyStates(start('direct'), ['ask', 'approve-read', 'collect'], next).at(-1)!;
  if (first.last?.kind !== 'tokens' || !first.last.saysScope) throw new Error('expected a response that says its scope');
  const [, again, , replaced] = storyStates(first, ['ask', 'approve-all', 'collect'], next);
  if (again?.last?.kind !== 'ask' || replaced?.last?.kind !== 'tokens') throw new Error('expected a second request and grant');
  return { said: first.last.granted.join(' '), asked: again.last.scopes.join(' '), from: CARDS[first.holds!.card], to: CARDS[replaced.holds!.card] };
};

export const questions = {
  1: () => {
    const f = fewer();
    return `The response’s scope says ${f.said}, so the agent sees orders:write is missing. You sign in again and it asks for ${f.asked}, everything it still needs; the new refresh token ${f.to} replaces ${f.from}.`;
  },
  2: () => `The agent rejects it: ${reason(checkResponse(SWAPPED)).reason}.`,
  3: () => `It does not show the link: ${reason(deviceLink(LOOKALIKE)).reason}. A link it shows has ${ORGANIZATION.name} and ${ORGANIZATION.domain} beside it.`,
  4: () => {
    const r = reason(refresh({ value: CARDS[0], client: AGENT.clientId, scopes: ['orders:read'], revoked: false }, assertionOf(THIEF)));
    return `${r.error}: ${r.reason}. The thief can sign an assertion only as itself.`;
  },
  5: () => {
    const password = whatTheCompanySees('password'), signIn = whatTheCompanySees('sign-in');
    return `It sees ${password.actor}, not ${signIn.actor}, so it can limit ${password.limits} and can only ${password.toStop}. Through sign-in it could ${signIn.toStop}${signIn.userAffected === false ? ' without affecting you' : ''}.`;
  },
};
