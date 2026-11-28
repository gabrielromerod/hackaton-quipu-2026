# Analysis-to-visualization data contract

Status: conventions only; no output schema or producer has been implemented.

Analysis owns the derivation of results. Visualization owns their presentation. Before connecting them, document each output's filename, format, schema version, field names and types, null semantics, units, identifier relationships, and ordering.

Every reproducible result must identify its source edition and revision, research question, filtering and scoring parameters, random seed when applicable, and generation command. Keep original QU identifiers, KH record identifiers, and cord identifiers where relevant. Explicitly describe record boundaries and hierarchical relationships.

Schema changes must update the producer, consumer, examples, validation, and this document together. Keep generated data in `dataset/processed/`; do not commit restricted source data through a derived output. Introduce only the fields actually needed by the implementation.
