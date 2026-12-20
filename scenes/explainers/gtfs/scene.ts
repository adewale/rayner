import type { Diagram, DiagramPicture } from '../../../explain/drawing.ts';
import type { Box } from '../../../src/index.ts';
import { explain, setting } from '../../../explain/index.ts';
import { studio } from '../../../explain/testing.ts';
import { mermaid } from '../../../explain/drawing.ts';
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
      render: paintDayBefore,
      title: `Can you catch the eight o’clock bus?`,
      line: 'Will AB1 leave Beatty Airport at 8 tomorrow? Its trip uses FULLW.',
      predict: {
        prompt: `Which services run tomorrow, ${longDate(date)}?`,
        options: ['FULLW', 'WE', 'Both', 'Neither'],
        answer: running.length === 2 ? 'Both' : running[0] ?? 'Neither',
      },
      caption: `It’s ${longDate(before)}. You’re planning tomorrow’s ride from the airport at Beatty to Bullfrog. In the sample GTFS timetable, the stop is called Nye County Airport and the trip is AB1. There’s an 8:00 departure in the file.\n\nAB1 shares a service calendar called FULLW with six other trips. Today ${wasServices.length === 2 ? "both FULLW and the weekend service WE run" : wasServices.length ? `only ${wasServices[0]} runs` : "neither service runs"}. For tomorrow, calendar.txt gives ${patternForDate}. A 1 schedules service and a 0 leaves it off. There’s one more file to check. ${exceptionSummary}` });
    const started = tripsToday.filter((t) => !was.includes(t)),
      stopped = was.filter((t) => !tripsToday.includes(t));
    const routesOf = (trips: readonly Row[]) =>
      FEED.routes.filter((r) => trips.some((t) => t.route_id === r.route_id)).map((r) => r.route_short_name!);
    const services2 = (trips: readonly Row[]) => [...new Set(trips.map((t) => t.service_id!))];
    say('day', {
      render: paintDay,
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
      } The 8:00 row in stop_times.txt stays put. ${running.includes('FULLW') ? 'You can catch AB1 because FULLW runs today.' : 'You cannot catch AB1. The exception cancels FULLW today, taking all seven trips off the timetable.'}` });
    say('day-chart-before', {
      render: paintDayChartBefore, kind: 'detail' as const, title: `Trip times on ${longDate(before)}`, caption: `Go back one day. On ${shortDate(before)} the calendar activates ${of(was.length)}. A single trip like AB1 has a departure and an arrival. A repeating trip can stand for a whole stretch of the day, with vehicles leaving at regular intervals. Eleven trip records needn’t mean eleven buses.` });
    const ab1Change = wasServices.includes('FULLW') === running.includes('FULLW')
      ? 'AB1 runs on both days. The extra trips belong to WE.'
      : 'AB1 changes with every other FULLW trip.';
    say('day-chart', {
      render: paintDayChart,
      kind: 'detail' as const,
      title: `Trip times on ${longDate(date)}`,
      caption: `Advance the date from ${shortDate(before)} to ${shortDate(date)}. The number of active trips changes from ${was.length} to ${tripsToday.length}. ${ab1Change} The route and departure time stayed the same. What ties those trips together?` });
    const ab1Row = FEED.trips.find((t) => t.trip_id === 'AB1')!;
    say('route-trip', {
      render: paintRouteTrip,
      title: `Follow the 8:00 entry backwards`,
      line: `Follow AB1: route ${route(ab1Row.route_id!).route_short_name}’s trip ${ab1Row.trip_headsign}, service_id ${ab1Row.service_id}.`,
      // reference.md:120 and :260.
      caption:
        `The airport row in stop_times.txt gives you a time and a trip identifier, AB1. Use that identifier to find one row in trips.txt. It offers two ways forward.\n\nThe route_id tells you which route to draw on a map. The service_id tells you which calendar to consult. AB1 points to FULLW. That’s the name you need to decide whether to set your alarm.` });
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
      render: paintService,
      title: `AB1 runs only on the dates its service, ${ab1Row.service_id}, runs`,
      line: `Which rows of the two tables decide ${longDate(date)}?`,
      // reference.md:261, :356-357, :361, :363.
      caption: `A trip’s service_id must appear in calendar.txt, calendar_dates.txt or both. The first file sets the regular days of the week and a date range. The second adds or removes individual dates. Here ${services.map(x => `${x.id} (${x.trips} trips) is in ${where(x).replace(" only", " alone")}`).join(", and ")}.\n\n${answer}. If a planner changes one date for FULLW, the change follows the key to all seven trips.` });
    // ------------------------------------------------------------------ evaluate
    const day = weekday(date);
    say('evaluate', {
      render: paintEvaluate,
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
      caption: `${longDate(date)} falls within the date range of ${today.every(x => x.inRange) ? "both services" : "one service"}. ${today.map(x => x.exception === 2 ? `The ${day} entry normally schedules ${x.serviceId}. But calendar_dates.txt lists ${x.serviceId},${date},2. That final 2 removes the service for this date.` : `The ${day} entry for ${x.serviceId} is ${Number(x.weekday)}, so ${x.runs ? "it runs" : "it stays off"}.`).join(" ")}\n\nThat accounts for ${tripsToday.length} active trips out of ${FEED.trips.length}. An exception changes a whole service calendar for a date. Even a new trip leaving an hour later would obey the same exception if it used FULLW.` });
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
      example: { week: grid, date }, draw: drawWeek, opening: ['gtfs-week:day'],
      title:
        grid.trips[col] === 0 && empties.length === 1
          ? `${longDate(date)} is the week’s one empty column`
          : `${upperFirst(weekday(date))} ${shortDate(date)} has ${runningHere.length === grid.services.length ? 'every service' : listed(runningHere)}; ${emptyWords.replace(/ is the week’s one empty column$/, ' is the empty one')}`,
      line: 'Filled: the service runs. Dashed: calendar_dates.txt removes it. Blank: not that weekday.',
      caption:
        `On Monday both services contribute zero trips, for different reasons. FULLW lost seven. WE had none scheduled. On Saturday FULLW contributes seven and WE adds four. ` +
        `${listed(grid.services.map((x) => `${x.serviceId}’s weekly pattern covers ${pattern(x.cells)}`))}. ` +
        (removedCells.length
          ? `${numberWord(removedCells.length, { capital: true })} calendar_dates.txt row${removedCells.length > 1 ? 's' : ''}, ${listed(removedCells.map((r) => `${r.serviceId},${r.date},2`))}, ${removedCells.length > 1 ? 'empty' : 'empties'} ${listed(removedCells.map((r) => `${r.serviceId}’s ${upperFirst(weekday(r.date))} cell`))}. `
          : '') +
        (empties.length === 1
          ? `With no other service on that weekday, there are no trips on ${shortDate(empties[0]!)}. `
          : '') +
        'Remove the exception and seven FULLW trips return, including AB1. WE still skips Monday.' });
    // ------------------------------------------------------------------ trip-stops
    const ab1 = stopTimesOf(FEED, 'AB1'),
      city1 = stopTimesOf(FEED, 'CITY1');
    const ab1First = ab1[0]!,
      ab1Last = ab1.at(-1)!;
    say('trip-stops', {
      render: paintTripStops,
      title: `Where can you get on?`,
      line: 'One row per stop a trip makes, in stop_sequence order.',
      // reference.md:121, :306, :309; frequencies :657, :664-667.
      caption: `When FULLW runs, AB1 leaves ${stopName(ab1First.stop_id!)} at ${clock(seconds(ab1First.departure_time!))} and reaches ${stopName(ab1Last.stop_id!)} at ${clock(seconds(ab1Last.arrival_time!))}. Both stops have a row in stop_times.txt. The stop_sequence numbers tell us their order. Bullfrog is the end of this trip, so the arrival there gives you no way to ride on.\n\nFor a trip that repeats, frequencies.txt supplies the time between vehicles, called the headway, for each part of the day.` });
    // ------------------------------------------------------------------ departures
    const at = stopDay(FEED, stopId, date);
    const name = stopName(stopId);
    const leaving = [...at.departures.map((d) => d.tripId), ...at.headways.map((h) => h.tripId)];
    const ending = at.ending.length
      ? ` ${listed(at.ending)} end${at.ending.length > 1 ? '' : 's'} here and ${at.ending.length > 1 ? 'do' : 'does'} not count.`
      : '';
    const usual = leaving.length ? null : stopDay(FEED, stopId, date, { byCalendar: true });
    say('departures', {
      example: { departures: at, usual, date }, draw: departuresPicture(FEED),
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
      caption: `${!leaving.length ? `On ${shortDate(date)}, the calendar rules out departures from ${name}. The weekly pattern alone would have sent buses there.` : at.headways.length ? `${listed(at.headways.map(h => h.tripId))} start at ${name}. The feed gives headways and leaves exact_times empty. Expect vehicles at roughly those intervals. The file promises no particular minute for the last one.${ending}` : `On ${shortDate(date)}, ${listed(at.departures.map(d => `${d.tripId} leaves at ${clock(d.time)}`))}.${ending}`}\n\nTo build a departure board, first find the services active on the date. Keep their trips, then check that the stop comes before the end of each trip. That gives the published schedule. Whether the bus actually turns up on time is a different question.` });

    const { scene: canvas, stage: s } = studio(this);
    /** The right column as a view of the step's state: check compares its words with the state at each step's end. */
    const column = async (rows: (st: GtfsState) => readonly (string | { head: string })[]) => {
      await s.action({ add: (st, drawing) => drawColumn(rows(st), drawing.look) });
    };

    const drawEr = (_st: GtfsState, shown: DiagramPicture) => shown;
    const priorDay = { date: before, running: was.map(t => t.trip_id!) };
    const edits = ganttEdits(FEED, before, date);
    const selectedDay = { date, running: tripsToday.map(t => t.trip_id!), edits: edits.length };
    const tripsByRoute = FEED.routes.map(
        (r) => [r.route_id!, FEED.trips.filter((t) => t.route_id === r.route_id).map((t) => t.trip_id!)] as const,
      );
    const calendar = SAMPLE_FEED['calendar.txt']!.split('\n');
    const rows = ['# calendar.txt', ...calendar, '# calendar_dates.txt', ...SAMPLE_FEED['calendar_dates.txt']!.split('\n')];
    let chart: Diagram;
    let er: Diagram;

    async function paintDayBefore() {
      canvas.state.day = priorDay;
      await s.action({ add: (st, drawing) => {
        const day = field(st, 'day');
        return drawDaySummary(day.date, FEED.routes.length, day.running.length, FEED.trips.length, {
          time: clock(seconds(ab1First.departure_time!)).padStart(5, '0'),
          id: ab1Row.trip_id!, service: ab1Row.service_id!, runs: day.running.includes(ab1Row.trip_id!),
        }, drawing);
      } });
    }

    async function paintDay() {
      // Keep the same route card while only the date and active-trip count change.
      await s.action({ change: { day: selectedDay }, staged: false });
    }

    async function paintDayChartBefore() {
      canvas.state.day = priorDay;
      chart = await s.action({ draw: s.show({ source: ganttSource(FEED, priorDay.date) }, { box: FULL }) });
    }

    async function paintDayChart() {
      await chart.morph({ source: ganttSource(FEED, selectedDay.date) }, { ops: edits });
      canvas.state.day = selectedDay;
    }

    async function paintRouteTrip() {
      er = await s.action({ draw: s.show({ source: ER }, { box: LEFT }) });
      // The calendar the trip's service_id points to is in view too, whole, for the next step.
      await er.enlarge(['entity:ROUTE', 'entity:TRIP', 'entity:CALENDAR'], { zoom: ZOOM });
      s.diagramView(er, drawEr);
      await s.action({ shown: { ...canvas.shown, dim: ['entity:ROUTE', 'entity:TRIP', 'entity:CALENDAR'], marks: { 'rel:ROUTE-TRIP#0': er.emphasis } } as DiagramPicture });
      // `ab1`: the trip the column follows, as trips.txt has it.
      canvas.state.tripsByRoute = Object.fromEntries(tripsByRoute);
      canvas.state.ab1 = { route_id: ab1Row.route_id, service_id: ab1Row.service_id };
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
    }

    async function paintService() {
      await s.action({ draw: er });
      await s.action({ shown: {} });
      await s.liveDiagram(er, () => er.enlarge(['entity:CALENDAR', 'entity:CALENDAR_DATE', 'entity:TRIP'], { zoom: ZOOM }));
      const either = { color: er.emphasis, as: 'either table' };
      await s.action({ shown: { ...canvas.shown, dim: ['entity:CALENDAR', 'entity:CALENDAR_DATE', 'entity:TRIP'], marks: { 'rel:CALENDAR-TRIP#0': either, 'rel:CALENDAR_DATE-TRIP#0': either } } as DiagramPicture });
      canvas.state.services = services;
      await column((st) => field(st, 'services').flatMap((x) => [{ head: `${x.id}, ${x.trips} trips` }, `In ${where(x)}`]));
    }

    async function paintEvaluate() {
      canvas.shown = {};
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
      await s.action({ state: { ...canvas.state, today } });
      await s.card(st => {
        const { date: on, running: trips } = field(st, 'day');
        return {
          rows: [
            [`${clock(seconds(ab1[0]!.departure_time!)).padStart(5, '0')} → ${ab1Row.trip_id} → ${ab1Row.service_id}`,
              tripsOf(ab1Row.service_id!).map(t => t.trip_id).join(' · ')],
            ...field(st, 'today').map(x => [x.serviceId, verdict(x, on)] as const),
            ['Trips that run', `${trips.length} of ${FEED.trips.length}`],
          ],
          at: [-7.55, -4.25, 7.55, -0.85], width: 13, size: 0.31,
        };
      });
    }

    async function paintTripStops() {
      const city1Bands = bandsOf(FEED, 'CITY1'), stbaBands = bandsOf(FEED, 'STBA');
      await s.action({ draw: er.reveal('rest') });
      await er.enlarge(['entity:TRIP', 'entity:STOP_TIME', 'entity:STOP', 'entity:FREQUENCY'], { zoom: ZOOM });
      s.diagramView(er, drawEr);
      await s.action({ shown: { ...canvas.shown, dim: ['entity:TRIP', 'entity:STOP_TIME', 'entity:STOP', 'entity:FREQUENCY'], marks: { 'rel:TRIP-STOP_TIME#0': er.emphasis, 'rel:STOP-STOP_TIME#0': er.emphasis } } as DiagramPicture });
      // `bands`: the frequencies.txt rows of the two repeating trips, which the column gives as headways.
      canvas.state.stopTimes = {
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
    }
  },
});
