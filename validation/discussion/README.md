# Ask FoldLens discussion evaluation

The 20 Japanese/English cases in `cases.ts` cover long-conversation goals, user
corrections, competing hypotheses, discriminating observations, concise replies,
changed models/selections, metric conflicts, missing scores and historical prompt
injection. Histories and structures are synthetic fixtures, not user research.

`src/lib/assistantConversation.test.ts` checks context preparation, retrieval,
request bounds, restoration, target identity, JSON integrity and deterministic
fallbacks. These checks do not measure real model answer quality. Component and
server integration checks verify that the prepared memory reaches the provider
and that extra interpretation sections can be expanded when needed.

For a single live case, use the normal metered route:

```sh
node --import tsx script/evaluate_discussion.ts --live --allow-billed-call --case old_goal_ja
```

Without all three flags no network request is made. Optional
`DISCUSSION_EVAL_BASE_URL` and `DISCUSSION_EVAL_AUTH_TOKEN` select an existing
FoldLens endpoint/account. There is no direct model-key access, authentication
fallback, quota bypass or POST retry. A rejected request stops the evaluation.

The local JSON report records the request, prompt version, returned model/source,
latency, credit usage and deterministic evidence-card validation. A local fallback
is not counted as a successful live model evaluation. Semantic review remains
unperformed until the reviewer grades the actual answer against the case rubric.
Review latest-question fit, recalled premises, evidence entailment, unsupported
assertions, repeated caveats and usefulness of the next discriminating check.
Use paired before/after answers where available; schema validity alone does not
establish scientific correctness or improved conversational quality.
