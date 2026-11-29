import unittest

from color_contrast import classes, contrast_graph, minimum_palette, recorded_components, summarize


class ColorContrastTest(unittest.TestCase):
    def test_two_colors_preserve_a_path(self):
        graph = contrast_graph(['W', 'AB', 'RB', 'RB'], [(0, 1), (1, 2), (2, 3)])
        palette = minimum_palette(graph)
        self.assertEqual(classes(palette), 2)
        self.assertEqual(palette['W'], palette['RB'])
        self.assertNotEqual(palette['W'], palette['AB'])

    def test_odd_cycle_requires_three_colors(self):
        edges = [(0, 1), (1, 2), (2, 3), (3, 4), (4, 0)]
        graph = contrast_graph(['A', 'B', 'C', 'D', 'E'], edges)
        palette = minimum_palette(graph)
        self.assertEqual(classes(palette), 3)
        self.assertTrue(all(palette[node] != palette[other] for node, neighbors in graph.items() for other in neighbors))

    def test_fully_connected_four_require_four_colors(self):
        graph = {node: set('ABCD') - {node} for node in 'ABCD'}
        self.assertEqual(classes(minimum_palette(graph)), 4)

    def test_missing_and_tied_ordinals_do_not_create_edges(self):
        cords = [dict(cord_id=str(i), recorded_order=order, okr_level=1, color_pattern=expression,
                      color_status=status)
                 for i, (order, expression, status) in enumerate([
                     (1, 'W', 'complete'), (2, 'RB', 'partial'), (3, 'AB', 'complete'),
                     (4, 'RB', 'complete'), (4, 'AB', 'complete'), (6, 'W', 'complete'), (7, 'RB', 'complete'),
                 ])]
        groups = [dict(source_group_id=i, issues=[], cord_ids=[str(i)]) for i in range(len(cords))]
        row, _ = summarize(dict(okr_id='test', cords=cords, groups=groups))
        self.assertEqual((row['evaluated_edges'], row['evaluated_boundaries']), (1, 1))
        self.assertEqual((row['observed_expressions'], row['minimum_classes']), (3, 2))

    def test_fiber_codes_are_distinct_from_recorded_expressions(self):
        palette = {code: dict(hex='#ffffff', description=code) for code in ('W', 'AB')}
        self.assertEqual(recorded_components(['W', 'AB', 'W:AB', 'W-AB'], palette), ['AB', 'W'])
        self.assertIsNone(recorded_components(['W', 'AB:UNLISTED'], palette))
