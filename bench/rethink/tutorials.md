# Five arguments before the artwork

Two treatments per subject. These sketches are alternatives to perform, not results from watching people use them. Hanoi and Reservoir Sampling have their own studies.

## Door

* Two snapshots. Show a shut door twice. One push fails, the next succeeds. The missing evidence is what happened between them.
* Cutaway. Keep the frame fixed, withdraw only the bolt, then rotate the panel. A key changes which movement is possible even if the opening looks the same.

Use the cutaway with the repeated push as a controlled test. [SCXML’s transition selection](https://www.w3.org/TR/scxml/#SelectingTransitions) separates the event from what the current configuration permits. A transition diagram alone would obscure the mechanism. Try a second representation that simply reports the bolt and panel as facts. A reader should be able to derive what another push will do, even without the picture.

## Sorting, first encounter

* A race between 9 and 10. The first character settles the race before the zero gets a vote.
* A detective story. Give two black boxes 4, 7 and 9. The same output cannot identify the comparison. Seek one new value that separates the rules.

Lead with the experiment. Then follow the first differing character as in [MDN’s comparison of 80 and 9](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/sort). Retain editable inputs, including equal values. The [specification](https://tc39.es/ecma262/multipage/indexed-collections.html#sec-comparearrayelements) explains the conversion of these numbers to strings. This does not specify a sorting algorithm.

## Sorting, live

* Freeze the input, print two possible outputs and circle disagreements. This shows where the rows differ but loses the history of an insertion.
* Keep 9 fixed as a witness. Grow 1 into 10 and 100 alongside it. Each extra zero makes a bigger number but leaves its first character untouched.

Use the second. Distinguish motion showing a rank change from a trace of an engine's implementation. Add 25 and 2 to separate the prefix rule from the first-character rule.

## Replacement policies

* Count the hits. The same rule wins by three and loses by four. A scoreboard hides why.
* Hand each cache the same three seats and the same queue. After the fourth arrival, freeze both. The very next name tells us which seat we wish we had kept.

Start with the missing seat and let the next request explain the totals. Our model keeps exact recency. [Redis’s approximation](https://redis.io/docs/latest/develop/reference/eviction/#apx-lru) illustrates one cost this comparison omits. The VLDB original was unavailable on this pass (HTTP 403), so use the two finite runs as evidence and avoid generalising to all scans.

## Pythagoras

* [Euclid I.47](https://mathcs.clarku.edu/~djoyce/java/elements/bookI/propI47.html) divides the large square and matches each piece to a smaller square using triangles of equal area.
* Two identical frames. Pay for the same four triangles twice. The unspent area has to agree, even before we know the lengths.

Use the second. Keep the first frame visible as evidence of what was paid for, then challenge the inference by changing the triangle. The proof depends on a right angle and the absence of overlaps at the endpoints.
