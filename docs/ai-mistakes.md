# Where Claude was wrong

A running list: what Claude got wrong, how it was caught, and the fix. Feeds the AI workflow section of DECISIONS.md.

| # | Date | What Claude got wrong | How it was caught | Fix / commit |
|---|------|-----------------------|-------------------|--------------|
| 1 | 2026-12-14 | In `psp-openapi.yaml` Claude wrote an unquoted comma inside a YAML flow mapping (`{ …, description: Merchant reference, echoed in the webhook. }`). The comma split the mapping, creating a bogus property `echoed in the webhook.`. The file looked fine when read. | Linting the spec with Redocly (`struct` error) before committing | Quoted the string; added `scripts/lint-api.sh` so every spec change gets linted |
| 2 | 2026-12-14 | In SDD §5.2 Claude wrote that a failed PSP refund call "is retried on the next delivery of the same order's webhook". That contradicts the webhook flow it had just drawn: repeat deliveries stop early with `DUPLICATE`/`IGNORED_FINAL`, so no retry would ever happen. | Claude caught it re-reading the SDD against the sequence diagram before handing it over | Text corrected: the failure is logged, and the outbox/retry is listed as cut |
| 3 | 2026-12-14 | Claude ran `git add <some files> && git commit`, assuming nothing else was staged. The IDE had already staged every file, so on branch DVL-00003 three commits came out with messages that didn't match their contents (e.g. "ADR-0011/0012" contained all the API specs). | Claude checked `git show --stat` after a commit chain stopped early, then checked every commit on the branch | Before pushing, rebuilt the branch's unpushed commits (`reset --soft main`) so each message matches its files. Now: unstage first, stage explicit paths, check `--stat` before pushing |
