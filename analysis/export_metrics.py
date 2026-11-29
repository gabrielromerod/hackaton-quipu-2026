"""Assemble ``metrics.json``: every tested rule next to the control that judges it.

Inputs are the outputs already written by the analysis (``findings.json`` is required; the others
are optional and their experiments are skipped when absent). Nothing is recomputed. The only
derived fields are ``exceeds_null`` (observed above the 97.5th percentile of its null) and
``verdict``, whose rules are written out in ``VERDICT_RULES`` so they can be audited and changed.

Verdicts describe whether a rule behaved as a pattern detector, not whether a quipu means something:
``works``, ``partial``, ``fails`` or ``not_evaluable``. ``role`` is ``method`` for a rule we propose
and ``control`` for a placebo that should not exceed its null.
"""

import json
from pathlib import Path

VERDICT_RULES = {
    'pair_huanuco': "partial when it exceeds its null but the generic 50% placebo exceeds its own null by at least as much; works otherwise",
    'full_template': 'not_evaluable when fewer than 10 windows have every required value',
    'color_groups': 'works when the observed difference exceeds its null at p <= 0.01',
    'santa_fourth_position': 'works when the observed count exceeds its null range',
    'closing_echo': 'fails when no record matches; low power is reported through shape_present',
    'rank_synthetic': 'partial: a synthetic benchmark where the hidden window comes from the corpus, so it measures retrieval and not history',
    'segmentation': 'works when the paired F1 interval against the color-only control excludes zero; partial otherwise',
    'incahuasi_pairs': 'works when every published pair ranks first by numeric similarity',
    'huanuco_extractor_order': 'fails when the observed count is within its null range',
    'color_retrieval': 'partial: the label is the numeric rule itself, so this measures retrieval, not history',
}


def read(path):
    return json.loads(path.read_text(encoding='utf-8')) if path.is_file() else None


def null_summary(block):
    return dict(mean=block['null_mean'], low=block['null_p025'], high=block['null_p975'],
                minimum=block['null_min'], maximum=block['null_max'])


def comparison(id_, role, unit, block, **extra):
    return dict(id=id_, role=role, kind='null_comparison', unit=unit, observed=block['observed'],
                null=null_summary(block), p_upper=block.get('p_upper'),
                exceeds_null=block['observed'] > block['null_p975'], **extra)


def build_metrics(directory):
    directory = Path(directory)
    findings = read(directory / 'findings.json')
    if findings is None:
        return None
    documentary = read(directory / 'documentary-patterns.json')
    archive = read(directory / 'archive-retrieval.json')
    closing = read(directory / 'closure-study.json')
    ranking = read(directory / 'rank-experiment.json')
    segmentation = read(directory / 'segmentation.json')
    numeric = findings['numeric']
    compared = numeric['comparisons']
    eligibility = numeric['eligibility']
    experiments = []

    pair = comparison('pair_huanuco', 'method', 'windows', compared['pair_0.04_windows'],
                      records=compared['pair_0.04_records']['observed'], evaluable_windows=numeric['evaluable_windows'],
                      evaluable_records=numeric['evaluable_records'], tolerance_pp=4)
    balance = comparison('balance_50', 'control', 'windows', compared['balanced_50_windows'],
                         records=compared['balanced_50_records']['observed'])
    asymmetric = comparison('asymmetric_70', 'control', 'windows', compared['asymmetric_70_windows'],
                            records=compared['asymmetric_70_records']['observed'])
    pair['verdict'] = 'partial' if pair['exceeds_null'] and balance['observed'] >= pair['observed'] else (
        'works' if pair['exceeds_null'] else 'fails')
    experiments += [pair, balance, asymmetric]

    full = comparison('full_template', 'method', 'windows', compared['full_windows'],
                      windows_total=eligibility['full_windows'], windows_with_all_values=eligibility['complete_full_windows'],
                      records_with_all_values=eligibility['complete_full_records'])
    full['verdict'] = 'not_evaluable' if eligibility['complete_full_windows'] < 10 else (
        'works' if full['exceeds_null'] else 'fails')
    experiments.append(full)

    edges = findings['associations']['color_edges']
    color = findings['associations']['color_within_minus_boundary']
    experiments.append(dict(
        id='color_groups', role='method', kind='null_comparison', unit='share_difference', observed=color['observed'],
        null=dict(mean=color['null_mean'], low=color['null_p025'], high=color['null_p975'],
                  minimum=color['null_min'], maximum=color['null_max']),
        p_upper=color['p_upper'], exceeds_null=color['observed'] > color['null_p975'],
        within_group=dict(same=edges['within_same'], pairs=edges['within_edges']),
        across_boundary=dict(same=edges['boundary_same'], pairs=edges['boundary_edges']),
        verdict='works' if color['p_upper'] <= 0.01 and color['observed'] > color['null_p975'] else 'fails'))

    study = documentary['santa']['maximum_position_study'] if documentary else None
    if study:
        santa = comparison('santa_fourth_position', 'method', 'series', study['control'],
                           series_in_santa=sum(study['santa'].values()), series_elsewhere=sum(study['outside_santa'].values()),
                           elsewhere_at_fourth=study['outside_santa'].get('4', 0))
        santa['verdict'] = 'works' if santa['exceeds_null'] else 'fails'
        experiments.append(santa)
    if documentary:
        order = documentary['huanuco']['extractor_order_control']
        extractors = comparison('huanuco_extractor_order', 'method', 'windows', order)
        extractors['verdict'] = 'fails' if not extractors['exceeds_null'] else 'works'
        experiments.append(extractors)

    if closing:
        variant = closing['variants']['singleton_end']
        echo = comparison('closing_echo', 'method', 'records', variant['control'], shape_present=variant['tested_shape'],
                          records_total=closing['records'], evaluable=variant['tested_shape'])
        echo['verdict'] = 'fails' if variant['control']['observed'] == 0 else ('works' if echo['exceeds_null'] else 'partial')
        experiments.append(echo)

    if ranking:
        test = {name: ranking['methods'][name]['test'] for name in ('numeric', 'plan')}
        experiments.append(dict(id='rank_synthetic', role='method', kind='benchmark', trials=test['plan']['trials'],
                                top_1=dict(numeric_only=test['numeric']['top_1'], blended=test['plan']['top_1']),
                                top_5=dict(numeric_only=test['numeric']['top_5'], blended=test['plan']['top_5']),
                                distractors=ranking['distractors'], verdict='partial'))

    if segmentation:
        joint, color = segmentation['models']['joint']['test'], segmentation['models']['color']['test']
        low, high = segmentation['paired_comparison']['f1_interval']
        coverage = segmentation['coverage']['test']
        experiments.append(dict(id='segmentation', role='method', kind='benchmark_f1', joint_f1=joint['f1'],
                                joint_precision=joint['precision'], joint_recall=joint['recall'], color_f1=color['f1'],
                                base_rate=coverage['boundaries'] / coverage['edges'], paired_f1_interval=[low, high],
                                test_records=segmentation['test_records'],
                                verdict='works' if low > 0 else 'partial'))

    if archive:
        pairs = [dict(records=p['records'], numeric_ranks=p['metrics']['numeric_jaccard']['ranks'],
                      color_ranks=p['metrics']['color_jaccard']['ranks']) for p in archive['pairs']]
        experiments.append(dict(id='incahuasi_pairs', role='method', kind='rank_check', pairs=pairs,
                                records_searched=archive['records'],
                                verdict='works' if all(set(p['numeric_ranks']) == {1} for p in pairs) else 'partial'))

    benchmark = findings['retrieval']['numeric_benchmark']
    methods = benchmark['methods']
    experiments.append(dict(id='color_retrieval', role='method', kind='retrieval', eligible=benchmark['eligible'],
                            positives=benchmark['positives'], prevalence=benchmark['prevalence'],
                            precision_at_20=dict(color_unigrams=methods['color_unigrams']['precision_at_20'],
                                                 ordered_colors=methods['ordered_colors']['precision_at_20']),
                            verdict='partial'))
    return dict(api_version=1, verdict_rules=VERDICT_RULES, experiments=experiments)


def build_comparisons(directory, record_keys):
    """Published record pairs with the cord-by-cord alignment of their shared values.

    Source: ``archive-retrieval.json``. A pair is kept only when both records are in the export.
    Returns None when the source file is absent.
    """
    archive = read(Path(directory) / 'archive-retrieval.json')
    if archive is None:
        return None
    pairs = []
    for pair in archive['pairs']:
        left, right = pair.get('record_keys', (None, None))
        if left not in record_keys or right not in record_keys:
            continue
        control = pair['lcs_order_control']
        pairs.append(dict(
            records=[left, right], labels=pair['records'], source_codes=pair['pair'],
            title='Incahuasi: pares publicados', method='numeric_sequence_alignment',
            shared=[dict(cord_ids=ids, value=row[2]) for ids, row in zip(pair['cord_ids'], pair['alignment'])],
            ranks=dict(numeric=pair['metrics']['numeric_jaccard']['ranks'], color=pair['metrics']['color_jaccard']['ranks']),
            order_control=dict(observed=control['observed'], null_mean=control['null_mean'], null_high=control['null_p975'],
                               p_upper=control['p_upper'])))
    return dict(api_version=1, pairs=pairs)
