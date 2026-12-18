# Reading protocol

For your number N take the ten IDs from bench/argument/briefs/N.txt. Read out/argument/packets/ID.txt for each. The letters identify three anonymised texts in a different order for each subject. Formatting and length may betray their origins. Do not read the key or pages. Extracted readings include visible diagram text or descriptions where available and may omit disclosures, motion or controls. Judge the reasoning available here, without assuming what the unseen interface does.

First read without sources. Record which argument best helps that reader explain a fresh case, or tie. Reward a concrete case, a necessary inference, a clear cause or invariant and room to apply it. Give specific evidence and say what the closest rival loses. Freeze this first judgment before looking up facts. Do not score length or feature count.

Then check one central claim from EACH reading against local independent evidence. Use topic model.test.ts, oracle, fixtures, standards or mathematical derivation. Use script.md for scope and to locate sources, never as sole proof. For project-specific behavior check the implementation. No network. Rate supported (S), contradicted (C), or unresolved (U, including missing answer, generic substitute or evidence insufficient). A truthful caveat about a different system leaves the target unresolved. Include the specific claim or gap for each letter plus a concrete anchor (test, value, section, counterexample). No credit just for linking an oracle. Correct reasons matter even if outputs agree.

Write bench/argument/review/N.json as an array of ten objects. Fields:
- id, pick ("A", "B", "C" or "tie"), reason (one or two precise sentences on explanatory quality)
- A, B, C (each [verdict, short justification including the claim])
- source (specific reference or short derivation), transfer (novel test question with expected reasoning, not recall), implication (one actual simplification, visual or performance insight for that example)
Use plain language. All ratings are assessments by a model. Keep work local. No other changes.
