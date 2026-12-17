import type { Box } from '../../../src/index.ts';
import { explain } from '../../../explain/index.ts';
import { illustrate } from '../lib/production.ts';
import { setting, mermaid } from '../../../explain/index.ts';
import type { DiagramPicture } from '../../../explain/index.ts';
import { SAMPLE_FEED } from './feed.ts';
import {
  readFeed,
  servicesOn,
  tripsOn,
  stopDay,
  stopTimesOf,
  bandsOf,
  ganttSource,
  ganttEdits,
  addDays,
  longDate,
  shortDate,
  weekday,
  clock,
  seconds,
  headwayWords,
  weekGrid,
} from './model.ts';
import type { Band, Cell, GtfsDate, Row, ServiceDay } from './model.ts';
import { drawColumn, drawDaySummary, drawWeek, departuresPicture, stopNameIn } from './picture.ts';
import { listed, numberWord, upperFirst } from '../lib/format.ts';
import { checkedBy } from '../lib/claims.ts';
import { field } from '../lib/field.ts';

// Sources, all at google/transit commit 3c9e7b9: the GTFS Schedule reference (lines quoted in
// ./model.ts and below) and its sample feed, whose files are copied in ./sample-feed-1.
const TRANSIT = 'https://github.com/google/transit/blob/3c9e7b904b5035349622f03e11851e25c16d1d99/gtfs/spec/en/';
const STYLE = 'github-light';
const FEED = readFeed(SAMPLE_FEED);

// The tables as an ER diagram, with only the columns the steps use and no key markers (at the
// camera's zoom a key marker's 9 px letters stay under 14 px). Tighter spacing than Mermaid's default
// lets each camera view reach 14 px. Cardinalities, from reference.md: trips.route_id is a required
// foreign ID (260); stop_times.trip_id is required (306) and a trip is "a sequence of two or more
// stops" (121); stop_times.stop_id is conditionally required (309: on-demand rows name a location
// instead); frequencies.trip_id is required (663); trips.service_id references calendar.service_id or
// calendar_dates.service_id (261), and calendar.txt has one row per service_id (333), calendar_dates.txt
// one per service_id and date (352).
const ER = `${mermaid.frontMatter({ er: { rankSpacing: 40, nodeSpacing: 30 } })}
erDiagram
  ROUTE ||--o{ TRIP : "route_id"
  TRIP ||--|{ STOP_TIME : "trip_id"
  STOP |o--o{ STOP_TIME : "stop_id"
  TRIP ||--o{ FREQUENCY : "trip_id"
  CALENDAR |o--o{ TRIP : "service_id"
  CALENDAR_DATE }o--o{ TRIP : "service_id"
  ROUTE {
    id route_id
    text route_short_name
  }
  TRIP {
    id trip_id
    id route_id
    id service_id
  }
  STOP_TIME {
    id trip_id
    int stop_sequence
    id stop_id
    time departure_time
  }
  STOP {
    id stop_id
    text stop_name
  }
  FREQUENCY {
    id trip_id
    time start_time
    time end_time
    int headway_secs
  }
  CALENDAR {
    id service_id
    enum monday
    enum tuesday
    enum wednesday
    enum thursday
    enum friday
    enum saturday
    enum sunday
    date start_date
    date end_date
  }
  CALENDAR_DATE {
    id service_id
    date date
    enum exception_type
  }`;

// The diagram takes the left of the stage, words the right; the day's chart takes the whole stage.
const LEFT: Box = [-7.55, -4.25, 1.75, 2.95];
const FULL: Box = [-7.8, -4.25, 7.8, 3.25];
const ZOOM = 1.2;

const STOPS = { airport: 'BEATTY_AIRPORT', stagecoach: 'STAGECOACH' } as const;
/** A stop's name without the feed's " (Demo)". */
const stopName = (id: string) => stopNameIn(FEED, id);
const stopChoice = (key: keyof typeof STOPS) => [key, stopName(STOPS[key])] as const;
const dateChoice = (date: string) => [date, longDate(date.replace(/-/g, '')).replace(/^(\w{3})\w+/, '$1')] as const;
const route = (id: string) => FEED.routes.find((r) => r.route_id === id)!;
const tripsOf = (serviceId: string) => FEED.trips.filter((t) => t.service_id === serviceId);

/** What one service's calendar rows say for a date, in a few words. */
function verdict(s: ServiceDay, date: GtfsDate): string {
  const day = weekday(date);
  if (!s.inCalendar)
    return s.exception === 1 ? `added on ${shortDate(date)}: runs` : 'no row for this date: no service';
  const pattern = `${day} ${s.weekday ? 1 : 0}${s.inRange ? '' : ', out of range'}`;
  if (s.exception === 2) return `${pattern}, but exception_type 2: no service`;
  if (s.exception === 1) return `${pattern}, but exception_type 1: runs`;
  return `${pattern}: ${s.runs ? 'runs' : 'no service'}`;
}

/** A date and the trips that run on it. */
type Day = { date: GtfsDate; running: string[]; edits?: number };
/** What the steps read from the feed, each part from the step that reads it. */
type GtfsState = {
  day?: Day;
  tripsByRoute?: Record<string, string[]>;
  /** The trip the column follows, as trips.txt has it. */
  ab1?: { route_id: string | undefined; service_id: string | undefined };
  services?: { id: string; trips: number; calendar: boolean; dates: number }[];
  today?: ServiceDay[];
  stopTimes?: {
    AB1: Row[];
    CITY1: number;
    bands: Record<'STBA' | 'CITY1', Band[]>;
  };
};
export default explain({
  meta: {
    sources: [
      TRANSIT + 'reference.md#L120-L121',
      TRANSIT + 'reference.md#L252-L267',
      TRANSIT + 'reference.md#L298-L311',
      TRANSIT + 'reference.md#L329-L363',
      TRANSIT + 'reference.md#L649-L667',
      TRANSIT + 'examples/sample-feed-1',
      'https://github.com/google/transit/blob/3c9e7b904b5035349622f03e11851e25c16d1d99/LICENSE',
    ],
    // The sentences that reach beyond the scenario on screen, and the tests that hold them.
    claims: [
      ...checkedBy(
        'model.test.ts: a route has departures only on dates',
        'A route has departures only on dates its trips’ service runs',
        'AB1 runs only on the dates its service',
      ),
      { says: 'only FULLW runs', shown: true as const },
    ],
  },
  settings: [
    setting('date', 'Date', [dateChoice('2007-06-04'), dateChoice('2007-06-05'), dateChoice('2007-06-09')]),
    setting('stop', 'Stop', [stopChoice('airport'), stopChoice('stagecoach')]),
  ],
  style: STYLE, headingSize: 0.6,
  model: (): GtfsState => ({}),
  shown: {} as DiagramPicture,
  narrative(say, options) {
    const answer = this.answer;
    const { date: selected, stop } = options;
    const date = selected.replace(/-/g, ''), before = addDays(date, -1), stopId = STOPS[stop];
    // ------------------------------------------------------------------ day-before
    const tripsToday = tripsOn(FEED, date);
    const today = servicesOn(FEED, date);
    const running = today.filter((x) => x.runs).map((x) => x.serviceId);
    const patternForDate = today.map((x) => `${x.serviceId} = ${Number(x.weekday)}`).join(', ');
    const exceptions = FEED.calendarDates.map(row =>
      `${row.exception_type === '2' ? 'removes' : 'adds'} ${row.service_id} on ${longDate(row.date!)}`);
    const exceptionSummary = exceptions.length === 1
      ? `The one exception in calendar_dates.txt ${exceptions[0]}.`
      : `The calendar_dates.txt file ${listed(exceptions)}.`;
    const was = tripsOn(FEED, before);
    const wasServices = servicesOn(FEED, before)
      .filter((x) => x.runs)
      .map((x) => x.serviceId);
    const of = (n: number) =>
      n === FEED.trips.length
        ? `all ${n} trips`
        : n
          ? `${n} of the ${FEED.trips.length} trips`
          : `none of the ${FEED.trips.length} trips`;
    say('day-before', {
      title: `On ${longDate(before)}, the sample feed runs ${of(was.length)}`,
      line: 'Will AB1 leave Beatty Airport at 8 tomorrow? Its trip uses FULLW.',
      predict: {
        prompt: `Which services run tomorrow, ${longDate(date)}?`,
        options: ['FULLW', 'WE', 'Both', 'Neither'],
        answer: running.length === 2 ? 'Both' : running[0] ?? 'Neither',
      },
      caption: `A timetable lists possible journeys. The calendar decides which ones run. On ${shortDate(before)} ${wasServices.length === 2 ? 'both timetables run' : wasServices.length ? `only ${wasServices[0]} runs` : 'neither runs'}. In calendar.txt the ${weekday(date)} column shows ${patternForDate}. A 1 schedules service and a 0 leaves it off. ${exceptionSummary}` });
    const started = tripsToday.filter((t) => !was.includes(t)),
      stopped = was.filter((t) => !tripsToday.includes(t));
    const routesOf = (trips: readonly Row[]) =>
      FEED.routes.filter((r) => trips.some((t) => t.route_id === r.route_id)).map((r) => r.route_short_name!);
    const services2 = (trips: readonly Row[]) => [...new Set(trips.map((t) => t.service_id!))];
    say('day', {
      title: `${longDate(date)} runs ${of(tripsToday.length)}`,
      line: `${running.length ? listed(running) + (running.length === 1 ? ' runs' : ' run') : 'Neither service runs'}. The same ${FEED.routes.length} routes remain in routes.txt.`,
      caption: `On ${shortDate(date)}, ${
        started.length
          ? `${numberWord(started.length)} trips under ${listed(services2(started))} start, on route${routesOf(started).length > 1 ? 's' : ''} ${listed(routesOf(started))}.`
          : ''
      }${
        stopped.length
          ? `${started.length ? ' ' + numberWord(stopped.length, { capital: true }) : numberWord(stopped.length)} trips under ${listed(services2(stopped))} stop.${tripsToday.length ? '' : ` A rider asking for today’s departures gets nothing.`}`
          : ''
      } The 8:00 departure still appears in stop_times.txt. Its trip AB1 ${running.includes('FULLW') ? 'runs' : 'cannot run'} because FULLW is ${running.includes('FULLW') ? 'active' : 'inactive'}.` });
    say('day-chart-before', { kind: 'detail' as const, title: `Trip times on ${longDate(before)}`, caption: 'One bar per trip, grouped by service_id. A repeating trip spans the hours vehicles leave its first stop; a one-off trip spans its first departure to last arrival. A bar marked no service does not run on this date.' });
    const ab1Change = wasServices.includes('FULLW') === running.includes('FULLW')
      ? 'AB1 runs on both days. The extra trips belong to WE.'
      : 'AB1 changes with every other FULLW trip.';
    say('day-chart', {
      kind: 'detail' as const,
      title: `Trip times on ${longDate(date)}`,
      caption: `Compare the FULLW bars on ${shortDate(before)} and ${shortDate(date)}. ${ab1Change} The route rows stay fixed while the active trip count changes from ${was.length} to ${tripsToday.length}.` });
    const ab1Row = FEED.trips.find((t) => t.trip_id === 'AB1')!;
    say('route-trip', {
      title: 'A route has no times; its trips do',
      line: `Follow AB1: route ${route(ab1Row.route_id!).route_short_name}’s trip ${ab1Row.trip_headsign}, service_id ${ab1Row.service_id}.`,
      // reference.md:120 and :260.
      caption:
        'An airport bus can stay on a map all week and run only on weekdays. The route_id in routes.txt leads to its rows in trips.txt. Each row you find gives you one scheduled trip. Read across that row to service_id, the key to the calendar that tells you which days it runs. Follow the diagram’s lines between tables. The end marks say how many rows can match.' });
    // ------------------------------------------------------------------ service
    const services = today.map(({ serviceId: id }) => ({
      id,
      trips: tripsOf(id).length,
      calendar: FEED.calendar.some((r) => r.service_id === id),
      dates: FEED.calendarDates.filter((r) => r.service_id === id).length,
    }));
    const where = (x: (typeof services)[number]) =>
      x.calendar && x.dates
        ? 'calendar.txt and calendar_dates.txt'
        : x.calendar
          ? 'calendar.txt only'
          : 'calendar_dates.txt only';
    const removedBy = today.filter((x) => x.exception === 2).map((x) => x.serviceId);
    say('service', {
      title: `AB1 runs only on the dates its service, ${ab1Row.service_id}, runs`,
      line: `Which rows of the two tables decide ${longDate(date)}?`,
      // reference.md:261, :356-357, :361, :363.
      caption: `A trip’s service_id must match a row of calendar.txt, of calendar_dates.txt, or both. calendar.txt gives a weekday pattern within a date range; calendar_dates.txt adds or removes a date. Several trips can share a service_id, so one exception stops them together without deleting their route. ${answer}: a route row promises nothing by itself. Here ${services
        .map((x) => `${x.id} (${x.trips} trips) is in ${where(x).replace(' only', ' alone')}`)
        .join(', and ')}.` });
    // ------------------------------------------------------------------ evaluate
    const day = weekday(date);
    say('evaluate', {
      predict: {
        prompt: 'Delete only the FULLW removal on Monday 4 June. How many trips return that day?',
        options: ['Only AB1', 'Seven', 'All eleven'],
        answer: 'Seven',
      },
      title: running.length
        ? `On ${longDate(date)}, ${listed(running)} ${running.length > 1 ? 'run' : 'runs'}`
        : `On ${longDate(date)}, no service runs`,
      line: removedBy.length
        ? `An exception_type 2 row removes ${listed(removedBy)}, overriding the ${day} column.`
        : `The ${day} column decides; no exception row matches this date.`,
      // reference.md:338-346 (weekday columns, range with end_date included) and :361-363 (exceptions).
      caption: `${longDate(date)} lies between start_date and end_date for ${today.every((x) => x.inRange) ? (today.length === 2 ? 'both services' : 'every service') : 'some services'}. ${today
        .map((x) =>
          x.exception === 2
            ? `${x.serviceId} has ${day} = 1, but calendar_dates.txt removes it on ${date} with exception_type 2, which overrides the weekly pattern`
            : `${x.serviceId} has ${day} = ${x.weekday ? 1 : 0}${x.runs ? ' and runs' : ''}`,
        )
        .join(
          '; ',
        )}. So ${tripsToday.length === 0 ? `none of the ${FEED.trips.length} trips runs` : tripsToday.length === FEED.trips.length ? `all ${FEED.trips.length} trips run` : `${numberWord(tripsToday.length)} of the ${FEED.trips.length} trips run`}.` });
    // ------------------------------------------------------------------ week: the services' dates as a grid
    const grid = weekGrid(FEED, date);
    const col = grid.dates.indexOf(date);
    const empties = grid.dates.filter((_, i) => grid.trips[i] === 0);
    const pattern = (cells: readonly Cell[]) => {
      const days = grid.dates.filter((_, i) => cells[i] !== 'off').map((d) => upperFirst(weekday(d)));
      return days.length === 7 ? 'every day' : days.length ? listed(days) : 'no day';
    };
    const removedCells = grid.services.flatMap((x) =>
      grid.dates.flatMap((d, i) => (x.cells[i] === 'removed' ? [{ serviceId: x.serviceId, date: d }] : [])),
    );
    const runningHere = grid.services.filter((x) => x.cells[col] === 'runs').map((x) => x.serviceId);
    const emptyWords = empties.length === 1 ? `${longDate(empties[0]!)} is the week’s one empty column` : empties.length ? `the week has ${numberWord(empties.length)} empty columns` : 'no column of the week is empty';
    say('week', {
      title:
        grid.trips[col] === 0 && empties.length === 1
          ? `${longDate(date)} is the week’s one empty column`
          : `${upperFirst(weekday(date))} ${shortDate(date)} has ${runningHere.length === grid.services.length ? 'every service' : listed(runningHere)}; ${emptyWords.replace(/ is the week’s one empty column$/, ' is the empty one')}`,
      line: 'Filled: the service runs. Dashed: calendar_dates.txt removes it. Blank: not that weekday.',
      caption:
        `Read down each date. Count seven trips for a filled FULLW cell and four for a filled WE cell. A dashed cell and a blank cell both contribute zero, for different reasons. ` +
        `${listed(grid.services.map((x) => `${x.serviceId}’s weekly pattern covers ${pattern(x.cells)}`))}. ` +
        (removedCells.length
          ? `${numberWord(removedCells.length, { capital: true })} calendar_dates.txt row${removedCells.length > 1 ? 's' : ''}, ${listed(removedCells.map((r) => `${r.serviceId},${r.date},2`))}, ${removedCells.length > 1 ? 'empty' : 'empties'} ${listed(removedCells.map((r) => `${r.serviceId}’s ${upperFirst(weekday(r.date))} cell`))}. `
          : '') +
        (empties.length === 1
          ? `With no other service on that weekday, ${shortDate(empties[0]!)}’s column is empty: 0 trips. `
          : '') +
        'Remove the exception and seven FULLW trips return, including AB1. WE still skips Monday.' });
    // ------------------------------------------------------------------ trip-stops
    const ab1 = stopTimesOf(FEED, 'AB1'),
      city1 = stopTimesOf(FEED, 'CITY1');
    const ab1First = ab1[0]!,
      ab1Last = ab1.at(-1)!;
    say('trip-stops', {
      title: 'What leaves a stop: rows of stop_times.txt',
      line: 'One row per stop a trip makes, in stop_sequence order.',
      // reference.md:121, :306, :309; frequencies :657, :664-667.
      caption: `The calendar has given us the trips. To find a departure we still need the stop. stop_times.txt joins trips to stops, one row for each stop a trip makes, in stop_sequence order, with its times. AB1 leaves ${stopName(ab1First.stop_id!)} at ${clock(seconds(ab1First.departure_time!))} and reaches ${stopName(ab1Last.stop_id!)} at ${clock(seconds(ab1Last.arrival_time!))}. A trip listed in frequencies.txt instead repeats on a headway between the start and end times of its rows there.` });
    // ------------------------------------------------------------------ departures
    const at = stopDay(FEED, stopId, date);
    const name = stopName(stopId);
    const leaving = [...at.departures.map((d) => d.tripId), ...at.headways.map((h) => h.tripId)];
    const ending = at.ending.length
      ? ` ${listed(at.ending)} end${at.ending.length > 1 ? '' : 's'} here and ${at.ending.length > 1 ? 'do' : 'does'} not count.`
      : '';
    say('departures', {
      title: !leaving.length
        ? `Nothing leaves ${name} on ${shortDate(date)}`
        : at.headways.length && !at.departures.length
          ? `${numberWord(at.headways.length, { capital: true })} frequency trips leave ${name} on ${shortDate(date)}`
          : `${numberWord(at.departures.length, { capital: true })} departure${at.departures.length > 1 ? 's' : ''} from ${name} on ${shortDate(date)}`,
      line: !leaving.length
        ? removedBy.length
          ? 'The card shows what calendar.txt alone would have sent from here.'
          : 'No trip runs that day, so no stop_times row counts.'
        : at.headways.length
          ? 'Headways with exact_times empty: the card gives gaps, not times.'
          : 'Each is a stop_times row here that is not its trip’s last.',
      // frequencies: reference.md:657 ("operators attempt to strictly maintain predetermined headways"),
      // :665 (end_time: when "service changes to a different headway (or ceases)"), :667 (exact_times empty).
      caption: !leaving.length
        ? `A departure is a stop_times row at the stop that is not its trip’s last. On ${shortDate(date)} no trip runs, so no row counts.${
            removedBy.length
              ? ` The card lists what calendar.txt alone would have sent from ${name} on a ${upperFirst(day)}, each marked removed.`
              : ''
          }`
        : at.headways.length
          ? `A departure is a stop_times row at the stop that is not its trip’s last. ${listed(at.headways.map((h) => h.tripId))} start here, on headways with exact_times empty: operators keep the gap, not a timetable. The reference does not say whether a vehicle leaves at end_time, so the card gives gaps.${ending}`
          : `A departure is a stop_times row at the stop that is not its trip’s last. On ${shortDate(date)} ${listed(at.departures.map((d) => `${d.tripId} leaves at ${clock(d.time)}`))}.${ending}` });

    illustrate(this, async function (s, showStep) {
      /** The right column as a view of the step's state: check compares its words with the state at each step's end. */
      const column = async (rows: (st: GtfsState) => readonly (string | { head: string })[]) => {
        await s.action({ add: (st, drawing) => drawColumn(rows(st), drawing.look) });
      };

      const drawEr = (_st: GtfsState, shown: DiagramPicture) => shown;
      await showStep('day-before');
      const priorDay = { date: before, running: was.map(t => t.trip_id!) };
      this.state.day = priorDay;
      await s.action({ add: (st, drawing) => {
        const day = field(st, 'day');
        return drawDaySummary(day.date, FEED.routes.length, day.running.length, FEED.trips.length, drawing);
      } });

      // ------------------------------------------------------------------ day
      const edits = ganttEdits(FEED, before, date);
      await showStep('day');
      const selectedDay = { date, running: tripsToday.map(t => t.trip_id!), edits: edits.length };
      // Keep the same route card while only the date and active-trip count change.
      await s.action({ change: { day: selectedDay }, staged: false });

      // The complete timetable is available in Details, after the main comparison has been read whole.
      await showStep('day-chart-before');
      this.state.day = priorDay;
      const chart = await s.action({ draw: s.show({ source: ganttSource(FEED, priorDay.date) }, { box: FULL }) });
      await showStep('day-chart');
      await chart.morph({ source: ganttSource(FEED, selectedDay.date) }, { ops: edits });
      this.state.day = selectedDay;

      // ------------------------------------------------------------------ route-trip
      const tripsByRoute = FEED.routes.map(
        (r) => [r.route_id!, FEED.trips.filter((t) => t.route_id === r.route_id).map((t) => t.trip_id!)] as const,
      );
      await showStep('route-trip');
      const er = await s.action({ draw: s.show({ source: ER }, { box: LEFT }) });
      // The calendar the trip's service_id points to is in view too, whole, for the next step.
      await er.enlarge(['entity:ROUTE', 'entity:TRIP', 'entity:CALENDAR'], { zoom: ZOOM });
      s.diagramView(er, drawEr);
      await s.action({ shown: { ...this.shown, marks: { 'rel:ROUTE-TRIP#0': er.emphasis } } as DiagramPicture });
      // `ab1`: the trip the column follows, as trips.txt has it.
      this.state.tripsByRoute = Object.fromEntries(tripsByRoute);
      this.state.ab1 = { route_id: ab1Row.route_id, service_id: ab1Row.service_id };
      await column((st) => {
        const ab1 = field(st, 'ab1');
        return [
          { head: 'AB1 in trips.txt' },
          `route_id ${ab1.route_id}, service_id ${ab1.service_id}`,
          { head: 'Trips by route_id' },
          ...Object.entries(field(st, 'tripsByRoute')).map(
            ([id, trips]) =>
              `Route ${route(id).route_short_name}: ${trips.length > 3 ? `${trips[0]} to ${trips.at(-1)}` : listed(trips)}`,
          ),
          { head: 'Line ends' },
          'Bar: one; circle: or none; crow’s foot: many',
        ];
      });
      await showStep('service');
      await s.action({ draw: er });
      await s.action({ shown: {} });
      await s.liveDiagram(er, () => er.enlarge(['entity:CALENDAR', 'entity:CALENDAR_DATE', 'entity:TRIP'], { zoom: ZOOM }));
      const either = { color: er.emphasis, as: 'either table' };
      await s.action({ shown: { ...this.shown, marks: { 'rel:CALENDAR-TRIP#0': either, 'rel:CALENDAR_DATE-TRIP#0': either } } as DiagramPicture });
      this.state.services = services;
      await column((st) => field(st, 'services').flatMap((x) => [{ head: `${x.id}, ${x.trips} trips` }, `In ${where(x)}`]));
      const calendar = SAMPLE_FEED['calendar.txt']!.split('\n');
      const rows = ['# calendar.txt', ...calendar, '# calendar_dates.txt', ...SAMPLE_FEED['calendar_dates.txt']!.split('\n')];
      await showStep('evaluate');
      this.shown = {};
      await s.action({ draw: s.code(st => {
        const on = field(st, 'day').date;
        const applies = FEED.calendarDates.findIndex(r => r.date === on && st.today?.some(x => x.serviceId === r.service_id && x.exception));
        return {
          lines: rows, at: [-7.55, -0.6, 7.55, 3.1], size: 0.2, key: 'tables',
          lit: !st.today ? null : applies < 0
            ? { lines: [2, calendar.length], as: 'decides this date' }
            : { lines: calendar.length + 3 + applies, as: 'applies on this date' },
        };
      }) });
      await s.action({ state: { ...this.state, today } });
      await s.card(st => {
        const { date: on, running: trips } = field(st, 'day');
        return {
          rows: [
            ...field(st, 'today').map(x => [x.serviceId, verdict(x, on)] as const),
            ['Trips that run', `${trips.length} of ${FEED.trips.length}`],
          ],
          at: [-7.55, -4.25, 7.55, -0.85], width: 10.5, size: 0.28,
        };
      });
      // A staged step: the stage is cleared and the grid drawn from `week` and `date`, the date it frames.
      // A phone opens on the date asked about, with its neighbours either side as room allows.
      await showStep('week', {
          example: { week: grid, date },
          draw: drawWeek,
          opening: ['gtfs-week:day'] });
      const city1Bands = bandsOf(FEED, 'CITY1'),
        stbaBands = bandsOf(FEED, 'STBA');
      await showStep('trip-stops');
      await s.action({ draw: er.reveal('rest') });
      await er.enlarge(['entity:TRIP', 'entity:STOP_TIME', 'entity:STOP', 'entity:FREQUENCY'], { zoom: ZOOM });
      s.diagramView(er, drawEr);
      await s.action({ shown: { ...this.shown, marks: { 'rel:TRIP-STOP_TIME#0': er.emphasis, 'rel:STOP-STOP_TIME#0': er.emphasis } } as DiagramPicture });
      // `bands`: the frequencies.txt rows of the two repeating trips, which the column gives as headways.
      this.state.stopTimes = {
        AB1: ab1,
        CITY1: city1.length,
        bands: { STBA: stbaBands, CITY1: city1Bands },
      };
      await column((st) => {
        const times = field(st, 'stopTimes'),
          [first, last] = [times.AB1[0]!, times.AB1.at(-1)!],
          { STBA: stba, CITY1: city } = times.bands;
        return [
          { head: 'AB1 in stop_times.txt' },
          `1: ${stopName(first.stop_id!)}, leaves ${clock(seconds(first.departure_time!))}`,
          `2: ${stopName(last.stop_id!)}, arrives ${clock(seconds(last.arrival_time!))}`,
          { head: 'In frequencies.txt' },
          `STBA: ${headwayWords(stba)}, ${clock(stba[0]!.start)} to ${clock(stba.at(-1)!.end)}`,
          `CITY1: ${headwayWords(city)}, in ${city.length} periods`,
        ];
      });
      // On a date an exception empties, show what calendar.txt alone would have sent from the stop.
      const usual = leaving.length ? null : stopDay(FEED, stopId, date, { byCalendar: true });
      // A staged step: the stage is cleared and the card drawn from the stop's day, the calendar-only day when that
      // is empty, and the date the card is titled with.
      await showStep('departures', {
          example: { departures: at, usual, date },
          draw: departuresPicture(FEED) });
    });
  },
});
