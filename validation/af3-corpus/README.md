# AF3 scientific calibration corpus

This directory defines a local-only workflow for validating FoldLens Finding rules against labelled AlphaFold 3 prediction ensembles. Prediction coordinates and confidence files are intentionally not committed here.

## Why the data stays local

AlphaFold 3 output can be governed by the AlphaFold 3 Output Terms of Use as well as the source repository's own conditions. A public benchmark may also be too large for normal source control. Review and accept the applicable terms yourself before using a dataset; do not copy third-party output into this repository merely to run calibration.

Primary references:

- Official output layout and metrics: <https://github.com/google-deepmind/alphafold3/blob/main/docs/output.md>
- Official AlphaFold 3 Output Terms of Use: <https://github.com/google-deepmind/alphafold3/blob/main/OUTPUT_TERMS_OF_USE.md>
- Large FoldBench-derived AF3 sampling corpus (681 targets, 200 predictions per target; modified PDB/CSV form, not directly ingestible as full FoldLens AF3 cases): <https://doi.org/10.5281/zenodo.21947583>
- Smaller research-associated AF3 ensembles with five confidence-ranked structures, whose per-record terms still require review: <https://doi.org/10.5281/zenodo.15698336>

## Corpus shape

Copy `manifest.example.json` to a local manifest. Each labelled case points to one extracted AF3 job directory containing the original `.cif`/`.mmcif` and optional confidence `.json` files. The runner uses the product parser and its current file, token and memory limits; there is no twelve-prediction cap.

Do not label a case from FoldLens output alone. The expected Primary Finding must be assigned by an identified domain reviewer with a written `labelRationale`, ideally while blinded to the current FoldLens result. `tags` record scientific coverage rather than acting as labels.

Run:

```sh
npm run calibrate:findings -- /absolute/path/to/manifest.json /absolute/path/to/report.json
```

The command:

1. uses the same parser and automatic deterministic pipeline as the product;
2. compares the observed Primary Finding and status with the human label;
3. records a SHA-256 input digest, RMSD/contact metrics, chain correspondence, ambiguity, and anchor-relative orientation;
4. summarizes the expected/observed confusion matrix, Primary quality-warning rate, orientation coverage, and cases close to a current threshold;
5. checks the manifest's minimum case count and required coverage tags;
6. writes a report without changing thresholds;
7. exits non-zero when labels deviate or an explicit coverage policy is unmet.

The report contains derived measurements and source paths, not raw coordinates. Review it before sharing because job names and paths can still be sensitive.

## Minimum release set

The release calibration set should contain, at minimum:

- heteromeric protein–protein complexes with stable and unstable interfaces;
- homomers with equivalent or symmetric chains;
- complexes with local interface agreement but global arrangement variation;
- clear single-model outliers and ensembles without a dominant group;
- missing-PAE and incomplete-correspondence cases;
- negative or deliberately ambiguous cases, not only successful predictions.

Threshold changes require a new threshold-set ID, a rationale, and a before/after report. A case close to a threshold is flagged for review but is not evidence by itself that the threshold should move. The runner never tunes a threshold in place.

## Blinded calibration and held-out evaluation

Use two separate manifests: `calibration.manifest.json` for threshold development and
`held-out.manifest.json` for the final evaluation. Keep all seeds/samples, copied
outputs, and closely related variants of one target in the same split. Record the
split assignment before viewing FoldLens findings. Never move a failing held-out
case into the calibration set after inspecting its output.

For each case, the reviewer first writes a rationale, expected finding/status,
and uncertainties using the original data. Then compare with FoldLens, retaining
both the original label and any later adjudication. Review every finding, not
only the primary finding or the aggregate pass rate. Record these error classes
in a separate adjudication sheet:

- **Overstatement:** the presented claim is stronger than the labelled evidence.
- **Unresolved uncertainty:** the software claims support where the reviewer
  judged correspondence, missing data, or ambiguity insufficient.
- **Omission:** an important labelled observation was not presented anywhere.
- **Scope mismatch:** a claim concerns a different reference, interface, residue
  set or alignment from the evidence used to assess it.

The current runner measures primary type/status deviations, required evidence,
coverage and threshold proximity. It does **not** automatically classify these
expert error classes or certify research validity. Save its report beside the
adjudication sheet. Threshold changes require a new threshold-set ID and a
calibration report; evaluate the unchanged selected rules on the held-out
manifest only after freezing them. Keep the uncalibrated product wording until
identified reviewers have completed that evaluation.
