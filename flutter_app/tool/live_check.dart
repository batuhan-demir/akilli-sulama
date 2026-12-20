// Çalışan sunucuya karşı uçtan uca deneme: dart run tool/live_check.dart [taban adres]
import 'dart:io';

import 'package:sulama/api/api_client.dart';
import 'package:sulama/api/models.dart';

Future<void> main(List<String> args) async {
  final base = args.isEmpty ? 'http://127.0.0.1:3000' : args.first;
  final api = ApiClient(baseUrl: base);
  var failed = false;

  Future<void> step(String name, Future<String> Function() run) async {
    try {
      stdout.writeln('OK   $name: ${await run()}');
    } catch (error) {
      failed = true;
      stdout.writeln('FAIL $name: $error');
    }
  }

  await step('health', () async => '${await api.health()}');

  await step('meta', () async {
    final meta = await api.meta();

    return 'kw=${meta.pumpKwChoices} hours=${meta.pumpHourChoices} '
        'demo=${meta.demo?.hourly.length} "${meta.demo?.rangesText}"';
  });

  await step('invalid phone', () async {
    try {
      await api.requestCode('12');

      throw StateError('expected 400');
    } on ApiException catch (error) {
      return '${error.status} ${error.code}';
    }
  });

  var phone = '';

  await step('auth/code', () async {
    final result = await api.requestCode('0555 000 00 09');
    phone = result.phone;

    return '${result.phone} / ${result.phoneLabel}';
  });

  await step('wrong code', () async {
    try {
      await api.verifyCode(phone, '000000');

      throw StateError('expected 401');
    } on ApiException catch (error) {
      return '${error.status} ${error.code}';
    }
  });

  await step('auth/verify', () async {
    final result = await api.verifyCode(phone, '123456');
    api.token = result.token;

    return 'token=${result.token.length} chars, '
        'onboarded=${result.user.onboarded}';
  });

  await step('PUT me', () async {
    final user = await api.saveProfile(
      'Ahmet',
      const Farm(pumpKw: 75, pumpHours: 10, tariffType: 'ptf', habit: 'night'),
    );

    return 'name=${user.name} onboarded=${user.onboarded} '
        'tariff=${user.farm?.tariffType}';
  });

  await step('GET me', () async => (await api.me()).phoneLabel);

  String? nextDay;

  await step('plan (default day)', () async {
    final plan = await api.plan();
    nextDay = plan.nextDay;

    return '${plan.dayLabel} | ${plan.statement} | cost=${plan.planCost} '
        'saving=${plan.saving} hourly=${plan.hourly.length} '
        'soil=${plan.soil?.status} forecast=${plan.forecast?.items.length}';
  });

  if (nextDay != null) {
    await step('plan ($nextDay)', () async {
      final plan = await api.plan(date: nextDay);

      return '${plan.date} ${plan.rangesText}';
    });
  }

  await step('season', () async {
    final season = await api.season();

    return 'options=${season.options.length} '
        'best=${season.options.where((o) => o.best).map((o) => o.label)} '
        'sources=${season.sources.length} backtest=${season.backtest?.model}';
  });

  await step('assistant starters', () async {
    final starters = await api.assistantStarters();

    return '"${starters.greeting}" ${starters.suggestions}';
  });

  await step('assistant', () async {
    final reply = await api.askAssistant(
      message: 'Neden bu saatler?',
      history: const [],
    );

    return 'engine=${reply.engine} action=${reply.action?.type} '
        '"${reply.reply}"';
  });

  exit(failed ? 1 : 0);
}
