# The last song of the night

Read [scene.ts](scene.ts) first. It tells the radio story from the first call to midnight.
After any positive number N of calls, each caller has probability 1/N.
The first caller starts with certainty. When N exceeds one, the new caller
has one winning ticket in N. Each earlier caller wins with probability
1/(N − 1) × (N − 1)/N = 1/N. These odds are over all possible draws.

Both editions use the same paragraphs in the same order. The player presents each beat with its picture.
The essay combines paragraphs and lets the reader change just the third draw
or the number of callers. The six outcomes make the distinction between
an equal chance before the draw and a known result after it visible.

[model.ts](model.ts) uses Rayner’s existing reservoir example for one possible
sequence of requests. Caller 17 wins by construction. The probability argument
assumes independent uniform tickets and a stopping time fixed independently of
the draws. One listener has one entry. No distribution is inferred from this trace.

[pictures.ts](pictures.ts) draws the model. [render.mjs](render.mjs) records
Rayner frames at build time including a second scene for the controlled comparison.
[build.mjs](build.mjs) emits one section per narrative step. The two files
differ only in which view opens first. Append `?mode=essay#fair` to either
file to read from Bob’s objection, or `?mode=player#one-more` to step through
the proof. You can also switch views in the header. The choice of which
illustrations and headings to retain is editorial and specific to this example.
The parameter is local to this prototype. [player.js](player.js) handles
navigation and displays the frames without running a second simulation.

From this folder in the Rayner checkout with Node 24 and repository dependencies installed,
run the following commands. Choose an existing output directory.

    node test.mjs
    node build.mjs /tmp
    node browser.mjs /tmp

The browser check supplies the HTML bytes directly to offline Chromium.
The two exported files are self-contained and require a modern browser with
DecompressionStream. The source archive is an example for this checkout and
does not bundle Rayner or its dependencies.
