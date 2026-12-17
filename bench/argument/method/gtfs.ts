// Evidence: sample-feed-1 via feed.ts. model.test.ts compares the June 4 week and departures with gtfs-kit 13.0.1.
import { page } from '../page.ts';
import { SAMPLE_FEED } from '../../../scenes/explainers/gtfs/feed.ts';
import { readFeed, tripsOn, servicesOn, clock, stopDay, headwayWords } from '../../../scenes/explainers/gtfs/model.ts';
const f = readFeed(SAMPLE_FEED), mon='20070604';
const days = ['20070603',mon,'20070605','20070609'];
const rows = days.map((d,i)=>{
  const services = servicesOn(f,d).filter(s=>s.runs).map(s=>s.serviceId);
  const times = stopDay(f,'BEATTY_AIRPORT',d).departures.map(a=>clock(a.time));
  return `<tr><th>${['Sun 3','Mon 4','Tue 5','Sat 9'][i]}</th><td>${services.join(', ')||'None'}</td><td>${tripsOn(f,d).length}</td><td>${times.join(', ')||'None'}</td></tr>`;
});
const shuttle=stopDay(f,'STAGECOACH','20070605').headways.find(h=>h.tripId==='STBA')!;
export default page("Why does a GTFS route have no departures today?", `
<p>On Tuesday a bus leaves the airport for Bullfrog at 8 am. On Monday the same departure is in the file, yet there’s no bus. The route names a service passengers recognize. Each <b>trip</b> on it gets its running dates separately.</p>
<figure><table><tr><th>June</th><th>Active services</th><th>Trips</th><th>Airport departures</th></tr>${rows.join('')}</table>
<figcaption>Google’s 2007 sample feed. Trip counts cover the whole feed. The last column counts only trips leaving the airport. Saturday has two different buses at 8 am.</figcaption></figure>
<h2>Follow the missing 8 am bus</h2>
<ol><li>In <code>stop_times.txt</code> the airport departure belongs to trip <b>AB1</b>.</li>
<li>In <code>trips.txt</code> AB1 names route AB and <code>service_id</code> FULLW.</li>
<li>In <code>calendar.txt</code> FULLW covers every day that week. WE covers weekends only.</li>
<li>In <code>calendar_dates.txt</code> one row overrides the weekly pattern.</li></ol>
<pre>FULLW,20070604,2</pre>
<p>Type 2 removes FULLW for Monday alone. WE is already off. All ${f.routes.length} routes remain listed.</p>
<details><summary>Remove that exception. How many trips return?</summary><p>${tripsOn(f,mon,{byCalendar:true}).length} return. To add the four weekend trips instead while keeping the removal, add <code>WE,20070604,1</code>. Type 1 adds service for one date.</p></details>
<aside>Check the stop too. The Tuesday shuttle starts at Stagecoach and runs ${headwayWords(shuttle.bands)} according to <code>frequencies.txt</code>. It ends at the airport. An arrival there gives you no outbound ride.</aside>
`, 'en');
