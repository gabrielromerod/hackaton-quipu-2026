# Analysis workspace

Own data preparation, model comparison, candidate ranking, and validation here. No pipeline has been implemented yet.

Before implementing an experiment, identify its primary research question, input revision, expected output, assumptions, and validation procedure. Consult the [reference model](../docs/reference/huanuco-model.md) and [dataset guide](../dataset/README.md).

Read immutable inputs from `dataset/raw/open-quipu/`. Write derived outputs to `dataset/processed/`, with parameters, random seeds, source identifiers, and reproduction commands. Document any consumer-facing schema in the [data contract](../docs/data-contract.md).

Add source modules, notebooks, tests, and a workspace dependency manifest only as they become necessary. Keep reusable research logic in modules and use notebooks for exploration and explanation. When adding the first implementation, document exact environment setup, run, and validation commands here.
