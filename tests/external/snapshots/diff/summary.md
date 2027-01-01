# nu-validator Benchmark Summary

- generated: 2027-01-01T05:22:26.325Z
- submodule: `f695b15e900fe523120c068d5d1a1ad039d156a1`
- nu-validator: `ghcr.io/validator/validator@sha256:4bf1a4d1f44dc2cd5efc1ac7c411c701e7dc60f44d6bb36f2e05162128cddc3a`
- markuplint: `5.11.0`
- node: `26.15.1`

## Totals

- files: **5747**
- match-error: **3658** (both tools flagged)
- match-clean: **873** (neither flagged)
- nu-only: **0** (only nu-validator flagged; markuplint coverage candidates — open a markuplint issue after a spec read)
- nu-over: **92** (nu-validator errors fully covered by spec-backed excluded-ids — confirmed over-detection)
- overall match rate: **78.8%**
- excluded-ids: 15 entries, 4 pattern(s)

## Per-Category

| Category | Files | Match rate | match-error | match-clean | ml-only | nu-only | nu-over |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| aria | 844 | 66.0% | 188 | 369 | 269 | 0 | 18 |
| assertions | 40 | 97.5% | 39 | 0 | 1 | 0 | 0 |
| attribute-errors | 3301 | 95.8% | 2899 | 262 | 70 | 0 | 70 |
| content-model | 98 | 95.9% | 50 | 44 | 4 | 0 | 0 |
| data-types | 56 | 96.4% | 48 | 6 | 0 | 0 | 2 |
| deprecated | 12 | 91.7% | 11 | 0 | 1 | 0 | 0 |
| global-attr | 61 | 85.2% | 30 | 22 | 9 | 0 | 0 |
| no-duplicate-id | 1 | 100.0% | 1 | 0 | 0 | 0 | 0 |
| require-attr | 5 | 100.0% | 5 | 0 | 0 | 0 | 0 |
| uncategorized | 1329 | 41.9% | 387 | 170 | 770 | 0 | 2 |

## Informational: ml-only

**1124** fixtures are flagged only by markuplint. This project does not pursue upstream nu-validator reports, so those fixtures feed a narrower audit: confirm with the spec, and if markuplint is the wrong one, fix the rule. The full list lives in `snapshots/diff/markuplint-only.json`.

### Top ml-only rules

| Rule | Count |
| --- | ---: |
| no-unknown-attr | 742 |
| no-invalid-attr-value | 527 |
| permitted-contents | 505 |
| no-deprecated-attr | 489 |
| no-obsolete-element | 484 |
| no-obsolete-attr | 337 |
| require-accessible-name | 196 |
| role-supports-aria-prop | 118 |
| link-types | 35 |
| require-owned-elements | 33 |

> `nu-only` entries are candidates for markuplint coverage work **after** verifying the relevant spec paragraph. `nu-over` entries are already confirmed nu-validator over-detection via `excluded-ids.json`. `ml-only` is informational; audit the spec before acting on any individual row.

