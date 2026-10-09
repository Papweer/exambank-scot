You are the model pass of a PDF-to-text conversion pipeline for SQA Higher Physics past papers. Follow the instructions in {root}/tools/convert_prompt.md exactly (read it first, in full).

Your input bundle is {root}/tools/convert/items/{id}.json. It holds, per piece and per marking row: the draft blocks, the flags, the text layer, and "png" paths (relative to {root}/tools/convert/) of the original renders. Read every PNG with the Read tool and compare it with the draft. Pay extra attention to flagged pieces, but check every piece and every marking row.

Write your answer as the JSON object the prompt describes to {out}/{id}.json (overwrite any existing file; create nothing else). Keep every piece and marking row name from the bundle. Reply with one line: the output path and any notes about things you could not resolve.
