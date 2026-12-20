import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:sulama/api/api_client.dart';
import 'package:sulama/app.dart';
import 'package:sulama/state/session.dart';

// SULAMA_SHOTS=<klasör> verilirse her adımın ekran görüntüsü oraya yazılır.
final _shotDir = Platform.environment['SULAMA_SHOTS'];
final _shotKey = GlobalKey();

List<Map<String, dynamic>> _hourly() {
  return [
    for (var hour = 0; hour < 24; hour++)
      {
        'hour': hour,
        'rate': hour >= 17 && hour < 22 ? 4.2 : (hour >= 6 ? 2.4 : 2.9),
        'on': (hour >= 6 && hour < 14) || (hour >= 15 && hour < 17),
        'label': '${hour.toString().padLeft(2, '0')}:00, PTF 2.863 TL/MWh',
      },
  ];
}

class _FakeServer {
  Map<String, dynamic>? farm;
  String? name;
  bool offline = false;

  Map<String, dynamic> get _user => {
    'phone': '05321234567',
    'phoneLabel': '0532 123 45 67',
    'name': name,
    'farm': farm,
    'onboarded': farm != null,
  };

  http.Response _json(Object body, [int status = 200]) {
    return http.Response.bytes(
      utf8.encode(jsonEncode(body)),
      status,
      headers: {'content-type': 'application/json; charset=utf-8'},
    );
  }

  Future<http.Response> handle(http.Request request) async {
    if (offline) {
      throw http.ClientException('offline');
    }

    final body = request.body.isEmpty
        ? <String, dynamic>{}
        : jsonDecode(request.body) as Map<String, dynamic>;

    switch ('${request.method} ${request.url.path}') {
      case 'GET /api/meta':
        return _json({
          'season': 2026,
          'defaultDay': '2026-07-17',
          'pumpKwChoices': [37, 55, 75, 110],
          'pumpHourChoices': [6, 8, 10, 12],
          'demoCode': '123456',
          'demo': {
            'date': '2026-07-17',
            'dayLabel': '17 Temmuz Cuma',
            'rangesText': '06:00-14:00 ve 15:00-17:00',
            'hourly': _hourly(),
          },
        });
      case 'POST /api/auth/code':
        return _json({
          'phone': '05321234567',
          'phoneLabel': '0532 123 45 67',
          'demo': true,
        });
      case 'POST /api/auth/verify':
        if (body['code'] != '123456') {
          return _json({
            'error': {'code': 'invalid_code', 'message': 'Kod hatalı.'},
          }, 401);
        }

        return _json({'token': 'test-token', 'user': _user});
      case 'GET /api/me':
        return _json(_user);
      case 'PUT /api/me':
        name = body['name'] as String?;
        farm = body['farm'] as Map<String, dynamic>?;

        return _json(_user);
      case 'GET /api/plan':
        final date = request.url.queryParameters['date'] ?? '2026-07-17';

        return _json({
          'date': date,
          'dayLabel': date == '2026-07-05'
              ? '5 Temmuz Pazar'
              : '17 Temmuz Cuma',
          'previousDay': '2026-07-16',
          'nextDay': null,
          'tariffType': farm?['tariffType'],
          'tariffName': "PTF'ye endeksli sözleşme, 75 kW",
          'statement':
              'Pompayı 06:00-14:00 ve 15:00-17:00 arasında çalıştırın.',
          'detail': '10 saat. Günün en ucuz saatleri.',
          'cta': 'season',
          'hours': [6, 7],
          'rangesText': '06:00-14:00 ve 15:00-17:00',
          'planCost': 1392.4,
          'nowCost': 2266.1,
          'saving': 873.7,
          'savingLabel': 'gece saatlerinize göre az',
          'hourly': _hourly(),
          'soil': {
            'irrigate': false,
            'status': 'Bugün sulamaya gerek yok',
            'detail': 'Toprakta yeterli su var.',
            'remainingPct': 42,
            'note': 'Örnek parsel. Kendi tarlanız için sensör gerekir.',
          },
          'message':
              '17 Temmuz Cuma: pompanızı 06:00-14:00 arasında çalıştırın.',
          'forecast': {
            'note': 'Fiyat açıklanmadan önce model tahmini.',
            'footnote': 'Sağdaki sayı: tutan saat / seçilen saat.',
            'items': [
              {
                'date': '2026-07-18',
                'dayLabel': '18 Tem Cmt',
                'rangesText': '05:00-15:00',
                'hits': 8,
                'of': 10,
              },
              {
                'date': '2026-07-19',
                'dayLabel': '19 Tem Paz',
                'rangesText': '06:00-16:00',
                'hits': null,
                'of': 10,
              },
            ],
          },
        });
      case 'GET /api/season':
        return _json({
          'season': 2026,
          'note': '75 kW pompa, günde 10 saat, 169 gün. Yalnız enerji bedeli.',
          'options': [
            {
              'key': 'single',
              'label': 'EPDK tek zamanlı',
              'group': 'epdk',
              'cost': 295814,
              'current': false,
              'best': false,
            },
            {
              'key': 'three',
              'label': 'EPDK üç zamanlı, önce gece',
              'group': 'epdk',
              'cost': 152298.0,
              'current': true,
              'best': true,
            },
          ],
          'takeaway': 'Üç zamanlı tarifede sezonda 143.516 TL az ödersiniz.',
          'pondNote': null,
          'ptfCaution': {
            'title': 'PTF sözleşmesi her yıl kazandırmıyor',
            'text': 'Fiyat piyasaya bağlıdır.',
          },
          'backtest': {
            'model': 38.5,
            'knownPrice': 42,
            'lastYearRule': 37.8,
            'note': '2025 verisiyle geriye dönük deneme.',
          },
          'sources': ['EPİAŞ Şeffaflık Platformu', 'EPDK tarife tabloları'],
        });
      case 'GET /api/assistant/starters':
        return _json({
          'greeting': 'Merhaba Ahmet. Planınızla ilgili sorabilirsiniz.',
          'suggestions': ['Neden bu saatler?', 'Bugün sulamalı mıyım?'],
        });
      case 'POST /api/assistant':
        final action = switch (body['message']) {
          'Tarifemi değiştir' => {
            'type': 'updateFarm',
            'farm': {...?farm, 'tariffType': 'three'},
            'label': 'Tarifemi EPDK üç zamanlı yap',
          },
          'Başka gün' => {
            'type': 'showDay',
            'date': '2026-07-05',
            'label': "5 Temmuz'u aç",
          },
          'Bilinmeyen' => {'type': 'dance', 'label': 'Dans et'},
          _ => {
            'type': 'navigate',
            'screen': 'season',
            'label': 'Sezon hesabını aç',
          },
        };

        return _json({
          'reply': 'Bu saatlerde PTF en düşük.',
          'engine': 'rules',
          'suggestions': ['Havuz yaptırsam ne kazanırım?'],
          'action': action,
        });
    }

    return _json({
      'error': {'code': 'not_found', 'message': 'Bulunamadı.'},
    }, 404);
  }
}

Future<void> _loadFonts() async {
  Future<void> load(String family, String path) async {
    final loader = FontLoader(family)
      ..addFont(
        Future.value(ByteData.sublistView(File(path).readAsBytesSync())),
      );

    await loader.load();
  }

  final config =
      jsonDecode(File('.dart_tool/package_config.json').readAsStringSync())
          as Map<String, dynamic>;
  final phosphor = (config['packages'] as List).firstWhere(
    (package) => (package as Map)['name'] == 'phosphor_flutter',
  );
  final root = Uri.parse((phosphor as Map)['rootUri'] as String).toFilePath();

  await load('Inter', 'assets/fonts/Inter.ttf');
  await load('Newsreader', 'assets/fonts/Newsreader.ttf');
  await load(
    'packages/phosphor_flutter/PhosphorRegular',
    '$root/lib/fonts/Phosphor.ttf',
  );
}

Future<void> _shot(WidgetTester tester, String name) async {
  if (_shotDir == null) {
    return;
  }

  final boundary = tester.renderObject<RenderRepaintBoundary>(
    find.byKey(_shotKey),
  );

  await tester.runAsync(() async {
    final image = await boundary.toImage(pixelRatio: 2);
    final data = await image.toByteData(format: ui.ImageByteFormat.png);

    File('$_shotDir/$name.png').writeAsBytesSync(data!.buffer.asUint8List());
  });
}

Future<Session> _startApp(
  WidgetTester tester,
  _FakeServer server, {
  String? token,
}) async {
  if (_shotDir != null) {
    await tester.runAsync(_loadFonts);
  }

  tester.view.physicalSize = const Size(780, 1688);
  tester.view.devicePixelRatio = 2;
  addTearDown(tester.view.reset);

  SharedPreferences.setMockInitialValues({'token': ?token});

  final session = Session(
    api: ApiClient(
      baseUrl: 'http://test.local',
      client: MockClient(server.handle),
    ),
    prefs: await SharedPreferences.getInstance(),
  );

  await tester.pumpWidget(
    RepaintBoundary(
      key: _shotKey,
      child: SulamaApp(session: session),
    ),
  );
  await session.start();
  await tester.pumpAndSettle();

  return session;
}

Future<void> _ask(WidgetTester tester, String message) async {
  await tester.enterText(find.byType(TextField), message);
  await tester.tap(find.bySemanticsLabel('Gönder'));
  await tester.pumpAndSettle();
}

Map<String, dynamic> _savedFarm() {
  return {'pumpKw': 75, 'pumpHours': 10, 'tariffType': 'ptf', 'habit': 'night'};
}

void main() {
  testWidgets('assistant actions update the farm and open a day', (
    tester,
  ) async {
    final server = _FakeServer()
      ..name = 'Ahmet'
      ..farm = _savedFarm();

    await _startApp(tester, server, token: 'saved-token');
    expect(find.text('Merhaba, Ahmet'), findsOneWidget);

    await tester.tap(find.bySemanticsLabel('Yardımcı'));
    await tester.pumpAndSettle();

    await _ask(tester, 'Bilinmeyen');
    expect(find.text('Dans et'), findsNothing);

    tester.view.viewInsets = const FakeViewPadding(bottom: 700);
    await tester.pumpAndSettle();
    expect(tester.getRect(find.byType(TextField)).bottom, lessThan(844 - 350));
    expect(tester.getRect(find.text('Yardımcı')).top, greaterThan(0));
    tester.view.resetViewInsets();
    await tester.pumpAndSettle();

    await _ask(tester, 'Tarifemi değiştir');
    await tester.tap(find.text('Tarifemi EPDK üç zamanlı yap'));
    await tester.pumpAndSettle();
    expect(server.farm!['tariffType'], 'three');
    expect(find.text('Ayar güncellendi'), findsOneWidget);

    await _ask(tester, 'Başka gün');
    await tester.tap(find.text("5 Temmuz'u aç"));
    await tester.pumpAndSettle();
    expect(find.text('Yardımcı'), findsNothing);
    expect(find.text('5 Temmuz Pazar'), findsOneWidget);
  });

  testWidgets('network errors show a retry button', (tester) async {
    final server = _FakeServer()..offline = true;

    await _startApp(tester, server);
    expect(find.text('Yeniden dene'), findsOneWidget);
    expect(find.text('Başlayalım'), findsNothing);

    server.offline = false;
    await tester.tap(find.text('Yeniden dene'));
    await tester.pumpAndSettle();
    expect(find.text('Başlayalım'), findsOneWidget);
  });

  testWidgets('plan keeps the session when the network drops', (tester) async {
    final server = _FakeServer()
      ..name = 'Ahmet'
      ..farm = _savedFarm();
    final session = await _startApp(tester, server, token: 'saved-token');

    server.offline = true;
    await tester.tap(find.bySemanticsLabel('Önceki gün'));
    await tester.pumpAndSettle();
    expect(find.text('Yeniden dene'), findsOneWidget);
    expect(session.api.token, 'saved-token');

    server.offline = false;
    await tester.tap(find.text('Yeniden dene'));
    await tester.pumpAndSettle();
    expect(find.text('17 Temmuz Cuma'), findsOneWidget);
  });

  testWidgets('sign in, answer questions, see plan, season and assistant', (
    tester,
  ) async {
    final server = _FakeServer();
    final session = await _startApp(tester, server);

    expect(
      find.text('Yarın pompa: 06:00-14:00 ve 15:00-17:00'),
      findsOneWidget,
    );
    await _shot(tester, '1-welcome');

    await tester.tap(find.text('Başlayalım'));
    await tester.pumpAndSettle();
    expect(find.text('Telefon numaranızla girin.'), findsOneWidget);

    await tester.enterText(find.byType(TextField), '0532 123 45 67');
    await _shot(tester, '2-phone');
    await tester.tap(find.text('Kod gönder'));
    await tester.pumpAndSettle();
    expect(
      find.text('0532 123 45 67 numarasına 6 haneli kod gönderdik.'),
      findsOneWidget,
    );

    await tester.enterText(find.byType(TextField), '000000');
    await tester.tap(find.text('Doğrula'));
    await tester.pumpAndSettle();
    expect(find.text('Kod hatalı.'), findsOneWidget);
    await _shot(tester, '3-code');

    await tester.enterText(find.byType(TextField), '123456');
    await tester.tap(find.text('Doğrula'));
    await tester.pumpAndSettle();
    expect(find.text('Size nasıl hitap edelim?'), findsOneWidget);
    expect(find.text('Soru 1 / 4'), findsOneWidget);

    await tester.enterText(find.byType(TextField), 'Ahmet');
    await tester.pumpAndSettle();
    await _shot(tester, '4-q1');
    await tester.tap(find.text('Devam'));
    await tester.pumpAndSettle();
    expect(find.text('Pompanız kaç kilovat?'), findsOneWidget);
    await _shot(tester, '4-q2');

    await tester.tap(find.text('Devam'));
    await tester.pumpAndSettle();
    await tester.tap(find.text("PTF'ye endeksli sözleşme"));
    await tester.pumpAndSettle();
    await _shot(tester, '4-q3');

    await tester.tap(find.text('Devam'));
    await tester.pumpAndSettle();
    await _shot(tester, '4-q4');
    await tester.tap(find.text('Planımı göster'));
    await tester.pumpAndSettle();

    expect(server.farm, {
      'pumpKw': 75,
      'pumpHours': 10,
      'tariffType': 'ptf',
      'habit': 'night',
    });
    expect(find.text('Merhaba, Ahmet'), findsOneWidget);
    expect(find.text('1.392 TL'), findsOneWidget);
    expect(find.text('874 TL'), findsOneWidget);
    await _shot(tester, '5-plan');

    await tester.drag(find.byType(ListView).first, const Offset(0, -700));
    await tester.pumpAndSettle();
    await _shot(tester, '5-plan-b');
    await tester.drag(find.byType(ListView).first, const Offset(0, -900));
    await tester.pumpAndSettle();
    await _shot(tester, '5-plan-c');

    await tester.tap(find.text('Sezon'));
    await tester.pumpAndSettle();
    expect(find.text('295.814 TL'), findsOneWidget);
    expect(find.text('En ucuz'), findsOneWidget);
    await _shot(tester, '6-season');

    await tester.tap(find.bySemanticsLabel('Yardımcı'));
    await tester.pumpAndSettle();
    expect(
      find.text('Merhaba Ahmet. Planınızla ilgili sorabilirsiniz.'),
      findsOneWidget,
    );

    await tester.tap(find.text('Neden bu saatler?'));
    await tester.pumpAndSettle();
    expect(find.text('Bu saatlerde PTF en düşük.'), findsOneWidget);
    expect(find.text('Hazır yanıt'), findsOneWidget);
    await _shot(tester, '7-assistant');

    await tester.tap(find.text('Sezon hesabını aç'));
    await tester.pumpAndSettle();
    expect(find.text('Yardımcı'), findsNothing);

    await tester.tap(find.text('Plan'));
    await tester.pumpAndSettle();
    await tester.drag(find.byType(ListView).first, const Offset(0, 3000));
    await tester.pumpAndSettle();
    await session.setThemeMode(ThemeMode.dark);
    await tester.pumpAndSettle();
    await _shot(tester, '8-plan-dark');

    await tester.tap(find.bySemanticsLabel('Ayarlar'));
    await tester.pumpAndSettle();
    expect(find.text('Soruları yeniden yanıtla'), findsOneWidget);
    await _shot(tester, '9-settings-dark');

    await tester.tap(find.text('Çıkış yap'));
    await tester.pumpAndSettle();
    expect(find.text('Başlayalım'), findsOneWidget);
    expect(session.api.token, isNull);
  });
}
