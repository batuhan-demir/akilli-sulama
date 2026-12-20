import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sulama/api/models.dart';
import 'package:sulama/theme.dart';
import 'package:sulama/widgets/hour_strip.dart';

List<HourSlot> _day() {
  return [
    for (var hour = 0; hour < 24; hour++)
      HourSlot(
        hour: hour,
        rate: 1.0 + hour,
        on: hour >= 6 && hour < 9,
        label: 'saat $hour',
      ),
  ];
}

void main() {
  test('columns start at noon and end at 11:00', () {
    final ordered = orderFromNoon(_day());

    expect(ordered.first.hour, 12);
    expect(ordered[12].hour, 0);
    expect(ordered.last.hour, 11);
  });

  testWidgets('tapping a column shows that hour label', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: buildTheme(Palette.light, Brightness.light),
        home: Scaffold(
          body: HourStrip(hourly: _day(), hint: 'Sütuna dokunun.'),
        ),
      ),
    );

    expect(find.text('Sütuna dokunun.'), findsOneWidget);
    expect(find.text('12:00'), findsOneWidget);

    await tester.tap(find.bySemanticsLabel('saat 7'));
    await tester.pump();

    expect(find.text('saat 7'), findsOneWidget);
    expect(find.text('Sütuna dokunun.'), findsNothing);
  });
}
