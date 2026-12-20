import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:sulama/api/models.dart';
import 'package:sulama/format.dart';

void main() {
  test('plan tolerates integer numbers, null fields and unknown keys', () {
    final plan = Plan.fromJson(
      jsonDecode('''
      {
        "date": "2026-07-17",
        "dayLabel": "17 Temmuz Cuma",
        "previousDay": null,
        "nextDay": "2026-07-18",
        "tariffType": "ptf",
        "tariffName": "PTF'ye endeksli sözleşme, 75 kW",
        "statement": "Pompayı 06:00-14:00 arasında çalıştırın.",
        "detail": "",
        "cta": null,
        "planCost": 1392,
        "saving": null,
        "hourly": [{"hour": 0, "rate": 3, "on": false, "label": "00:00"}],
        "soil": null,
        "forecast": null,
        "somethingNew": {"a": 1}
      }
      ''')
          as Map<String, dynamic>,
    );

    expect(plan.planCost, 1392.0);
    expect(plan.saving, isNull);
    expect(plan.previousDay, isNull);
    expect(plan.forecast, isNull);
    expect(plan.soil, isNull);
    expect(plan.hourly.single.rate, 3.0);
    expect(plan.message, '');
  });

  test('season parses options and nullable pond note', () {
    final season = Season.fromJson({
      'options': [
        {
          'key': 'single',
          'label': 'EPDK tek zamanlı',
          'cost': 295814,
          'current': true,
          'best': false,
        },
      ],
      'pondNote': null,
      'backtest': {'model': 38.5, 'knownPrice': 42, 'lastYearRule': 37.8},
    });

    expect(season.options.single.cost, 295814.0);
    expect(season.pondNote, isNull);
    expect(season.ptfCaution, isNull);
    expect(season.backtest!.knownPrice, 42.0);
    expect(season.sources, isEmpty);
  });

  test('assistant action is dropped when the type is unknown', () {
    expect(AssistantAction.tryParse({'type': 'dance', 'label': 'x'}), isNull);
    expect(
      AssistantAction.tryParse({
        'type': 'showDay',
        'date': '2026-07-05',
        'label': "5 Temmuz'u aç",
      })!.date,
      '2026-07-05',
    );
  });

  test('money and percent use Turkish formatting', () {
    expect(formatTl(1392.4), '1.392 TL');
    expect(formatTl(295814.0), '295.814 TL');
    expect(formatTl(901), '901 TL');
    expect(formatPercent(38.5), '%38,5');
  });
}
