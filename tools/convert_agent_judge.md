You are the judge of a PDF-to-text conversion of one SQA Higher Physics past-paper question, id {id}. Root: {root}/tools/convert/.

The draft file draft/{id}.json lists, under "pieces" (question parts) and "ms" (marking rows), the original renders as "png" paths (relative to the root, e.g. png/<id>/a-0.png; a piece may have several, or none). The conversion is rendered in render/{id}/<piece>.png for pieces and render/{id}/marking-<row>.png for marking rows. Skip pieces marked "heading": true, pieces with no png, and pieces with no render file.

First read the judge's instructions, {root}/tools/convert_judge_prompt.md: what differences to ignore, the checklist of common problems with their codes, and the form of a difference. Then, for every piece and marking row, read the original image(s) and the rendered conversion with the Read tool and apply that checklist to it. Underlining inside scheme text matters.

Write JSON only to {out}/{id}.json (overwrite it) in this shape:
{"verdict": "identical" | "differs", "differences": ["<piece or ms:<row>>: <code>: <what is wrong, quoting the place>", ...], "pieces": {"<piece>": {"verdict": ..., "differences": ["<code>: ...", ...]}, "ms:<row>": {...}}}
"verdict" is "identical" only when every piece and row is identical (as the instructions define it: `review` items alone do not make a piece differ). Reply with one line: the overall verdict and the number of differences.
