double _toDouble(Object? value) => value is num ? value.toDouble() : 0;

double? _toDoubleOrNull(Object? value) =>
    value is num ? value.toDouble() : null;

int _toInt(Object? value) => value is num ? value.round() : 0;

int? _toIntOrNull(Object? value) => value is num ? value.round() : null;

String _toText(Object? value) => value is String ? value : '';

String? _toTextOrNull(Object? value) => value is String ? value : null;

Map<String, dynamic>? _toMap(Object? value) {
  return value is Map ? value.cast<String, dynamic>() : null;
}

List<String> _toTexts(Object? value) {
  return value is List ? value.whereType<String>().toList() : <String>[];
}

List<T> _toList<T>(Object? value, T Function(Map<String, dynamic>) build) {
  if (value is! List) {
    return <T>[];
  }

  return value
      .whereType<Map>()
      .map((item) => build(item.cast<String, dynamic>()))
      .toList();
}

class HourSlot {
  const HourSlot({
    required this.hour,
    required this.rate,
    required this.on,
    required this.label,
  });

  factory HourSlot.fromJson(Map<String, dynamic> json) {
    return HourSlot(
      hour: _toInt(json['hour']),
      rate: _toDouble(json['rate']),
      on: json['on'] == true,
      label: _toText(json['label']),
    );
  }

  final int hour;
  final double rate;
  final bool on;
  final String label;
}

class DemoDay {
  const DemoDay({
    required this.dayLabel,
    required this.rangesText,
    required this.hourly,
  });

  factory DemoDay.fromJson(Map<String, dynamic> json) {
    return DemoDay(
      dayLabel: _toText(json['dayLabel']),
      rangesText: _toText(json['rangesText']),
      hourly: _toList(json['hourly'], HourSlot.fromJson),
    );
  }

  final String dayLabel;
  final String rangesText;
  final List<HourSlot> hourly;
}

class Meta {
  const Meta({
    required this.pumpKwChoices,
    required this.pumpHourChoices,
    required this.demo,
  });

  factory Meta.fromJson(Map<String, dynamic> json) {
    final demo = _toMap(json['demo']);

    return Meta(
      pumpKwChoices: _numbers(json['pumpKwChoices']),
      pumpHourChoices: _numbers(json['pumpHourChoices']),
      demo: demo == null ? null : DemoDay.fromJson(demo),
    );
  }

  final List<int> pumpKwChoices;
  final List<int> pumpHourChoices;
  final DemoDay? demo;

  static List<int> _numbers(Object? value) {
    if (value is! List) {
      return <int>[];
    }

    return value.whereType<num>().map((item) => item.round()).toList();
  }
}

class Farm {
  const Farm({
    required this.pumpKw,
    required this.pumpHours,
    required this.tariffType,
    required this.habit,
  });

  factory Farm.fromJson(Map<String, dynamic> json) {
    return Farm(
      pumpKw: _toInt(json['pumpKw']),
      pumpHours: _toInt(json['pumpHours']),
      tariffType: _toText(json['tariffType']),
      habit: _toText(json['habit']),
    );
  }

  final int pumpKw;
  final int pumpHours;
  final String tariffType;
  final String habit;

  Map<String, dynamic> toJson() {
    return {
      'pumpKw': pumpKw,
      'pumpHours': pumpHours,
      'tariffType': tariffType,
      'habit': habit,
    };
  }
}

class User {
  const User({
    required this.phone,
    required this.phoneLabel,
    required this.name,
    required this.farm,
    required this.onboarded,
  });

  factory User.fromJson(Map<String, dynamic> json) {
    final farm = _toMap(json['farm']);

    return User(
      phone: _toText(json['phone']),
      phoneLabel: _toText(json['phoneLabel']),
      name: _toTextOrNull(json['name']),
      farm: farm == null ? null : Farm.fromJson(farm),
      onboarded: json['onboarded'] == true,
    );
  }

  final String phone;
  final String phoneLabel;
  final String? name;
  final Farm? farm;
  final bool onboarded;
}

class CodeRequest {
  const CodeRequest({required this.phone, required this.phoneLabel});

  factory CodeRequest.fromJson(Map<String, dynamic> json) {
    return CodeRequest(
      phone: _toText(json['phone']),
      phoneLabel: _toText(json['phoneLabel']),
    );
  }

  final String phone;
  final String phoneLabel;
}

class AuthResult {
  const AuthResult({required this.token, required this.user});

  factory AuthResult.fromJson(Map<String, dynamic> json) {
    return AuthResult(
      token: _toText(json['token']),
      user: User.fromJson(_toMap(json['user']) ?? const {}),
    );
  }

  final String token;
  final User user;
}

class Soil {
  const Soil({
    required this.irrigate,
    required this.status,
    required this.detail,
    required this.remainingPct,
    required this.note,
  });

  factory Soil.fromJson(Map<String, dynamic> json) {
    return Soil(
      irrigate: json['irrigate'] == true,
      status: _toText(json['status']),
      detail: _toText(json['detail']),
      remainingPct: _toDouble(json['remainingPct']),
      note: _toText(json['note']),
    );
  }

  final bool irrigate;
  final String status;
  final String detail;
  final double remainingPct;
  final String note;
}

class ForecastItem {
  const ForecastItem({
    required this.dayLabel,
    required this.rangesText,
    required this.hits,
    required this.of,
  });

  factory ForecastItem.fromJson(Map<String, dynamic> json) {
    return ForecastItem(
      dayLabel: _toText(json['dayLabel']),
      rangesText: _toText(json['rangesText']),
      hits: _toIntOrNull(json['hits']),
      of: _toIntOrNull(json['of']),
    );
  }

  final String dayLabel;
  final String rangesText;
  final int? hits;
  final int? of;
}

class Forecast {
  const Forecast({
    required this.note,
    required this.footnote,
    required this.items,
  });

  factory Forecast.fromJson(Map<String, dynamic> json) {
    return Forecast(
      note: _toText(json['note']),
      footnote: _toText(json['footnote']),
      items: _toList(json['items'], ForecastItem.fromJson),
    );
  }

  final String note;
  final String footnote;
  final List<ForecastItem> items;
}

class Plan {
  const Plan({
    required this.date,
    required this.dayLabel,
    required this.previousDay,
    required this.nextDay,
    required this.tariffType,
    required this.tariffName,
    required this.statement,
    required this.detail,
    required this.cta,
    required this.rangesText,
    required this.planCost,
    required this.saving,
    required this.savingLabel,
    required this.hourly,
    required this.soil,
    required this.message,
    required this.forecast,
  });

  factory Plan.fromJson(Map<String, dynamic> json) {
    final soil = _toMap(json['soil']);
    final forecast = _toMap(json['forecast']);

    return Plan(
      date: _toText(json['date']),
      dayLabel: _toText(json['dayLabel']),
      previousDay: _toTextOrNull(json['previousDay']),
      nextDay: _toTextOrNull(json['nextDay']),
      tariffType: _toText(json['tariffType']),
      tariffName: _toText(json['tariffName']),
      statement: _toText(json['statement']),
      detail: _toText(json['detail']),
      cta: _toTextOrNull(json['cta']),
      rangesText: _toText(json['rangesText']),
      planCost: _toDoubleOrNull(json['planCost']),
      saving: _toDoubleOrNull(json['saving']),
      savingLabel: _toText(json['savingLabel']),
      hourly: _toList(json['hourly'], HourSlot.fromJson),
      soil: soil == null ? null : Soil.fromJson(soil),
      message: _toText(json['message']),
      forecast: forecast == null ? null : Forecast.fromJson(forecast),
    );
  }

  final String date;
  final String dayLabel;
  final String? previousDay;
  final String? nextDay;
  final String tariffType;
  final String tariffName;
  final String statement;
  final String detail;
  final String? cta;
  final String rangesText;
  final double? planCost;
  final double? saving;
  final String savingLabel;
  final List<HourSlot> hourly;
  final Soil? soil;
  final String message;
  final Forecast? forecast;
}

class SeasonOption {
  const SeasonOption({
    required this.key,
    required this.label,
    required this.cost,
    required this.current,
    required this.best,
  });

  factory SeasonOption.fromJson(Map<String, dynamic> json) {
    return SeasonOption(
      key: _toText(json['key']),
      label: _toText(json['label']),
      cost: _toDouble(json['cost']),
      current: json['current'] == true,
      best: json['best'] == true,
    );
  }

  final String key;
  final String label;
  final double cost;
  final bool current;
  final bool best;
}

class Caution {
  const Caution({required this.title, required this.text});

  factory Caution.fromJson(Map<String, dynamic> json) {
    return Caution(title: _toText(json['title']), text: _toText(json['text']));
  }

  final String title;
  final String text;
}

class Backtest {
  const Backtest({
    required this.model,
    required this.knownPrice,
    required this.lastYearRule,
    required this.note,
  });

  factory Backtest.fromJson(Map<String, dynamic> json) {
    return Backtest(
      model: _toDoubleOrNull(json['model']),
      knownPrice: _toDoubleOrNull(json['knownPrice']),
      lastYearRule: _toDoubleOrNull(json['lastYearRule']),
      note: _toText(json['note']),
    );
  }

  final double? model;
  final double? knownPrice;
  final double? lastYearRule;
  final String note;
}

class Season {
  const Season({
    required this.note,
    required this.options,
    required this.takeaway,
    required this.pondNote,
    required this.ptfCaution,
    required this.backtest,
    required this.sources,
  });

  factory Season.fromJson(Map<String, dynamic> json) {
    final caution = _toMap(json['ptfCaution']);
    final backtest = _toMap(json['backtest']);

    return Season(
      note: _toText(json['note']),
      options: _toList(json['options'], SeasonOption.fromJson),
      takeaway: _toText(json['takeaway']),
      pondNote: _toTextOrNull(json['pondNote']),
      ptfCaution: caution == null ? null : Caution.fromJson(caution),
      backtest: backtest == null ? null : Backtest.fromJson(backtest),
      sources: _toTexts(json['sources']),
    );
  }

  final String note;
  final List<SeasonOption> options;
  final String takeaway;
  final String? pondNote;
  final Caution? ptfCaution;
  final Backtest? backtest;
  final List<String> sources;
}

class AssistantStarters {
  const AssistantStarters({required this.greeting, required this.suggestions});

  factory AssistantStarters.fromJson(Map<String, dynamic> json) {
    return AssistantStarters(
      greeting: _toText(json['greeting']),
      suggestions: _toTexts(json['suggestions']),
    );
  }

  final String greeting;
  final List<String> suggestions;
}

class AssistantAction {
  const AssistantAction({
    required this.type,
    required this.label,
    this.screen,
    this.farm,
    this.date,
  });

  // Bilinmeyen ya da eksik eylem düğme olarak gösterilmez.
  static AssistantAction? tryParse(Object? value) {
    final json = _toMap(value);

    if (json == null) {
      return null;
    }

    final type = _toText(json['type']);
    final label = _toText(json['label']);
    final screen = _toTextOrNull(json['screen']);
    final farm = _toMap(json['farm']);
    final date = _toTextOrNull(json['date']);

    final valid = switch (type) {
      'navigate' => screen == 'plan' || screen == 'season',
      'updateFarm' => farm != null,
      'showDay' => date != null,
      _ => false,
    };

    if (!valid || label.isEmpty) {
      return null;
    }

    return AssistantAction(
      type: type,
      label: label,
      screen: screen,
      farm: farm == null ? null : Farm.fromJson(farm),
      date: date,
    );
  }

  final String type;
  final String label;
  final String? screen;
  final Farm? farm;
  final String? date;
}

class AssistantReply {
  const AssistantReply({
    required this.reply,
    required this.engine,
    required this.suggestions,
    required this.action,
  });

  factory AssistantReply.fromJson(Map<String, dynamic> json) {
    return AssistantReply(
      reply: _toText(json['reply']),
      engine: _toTextOrNull(json['engine']),
      suggestions: _toTexts(json['suggestions']),
      action: AssistantAction.tryParse(json['action']),
    );
  }

  final String reply;
  final String? engine;
  final List<String> suggestions;
  final AssistantAction? action;
}
