import 'package:flutter/material.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../state/session.dart';
import '../theme.dart';
import '../widgets/app_button.dart';
import '../widgets/app_text_field.dart';
import '../widgets/choices.dart';
import '../widgets/screen_frame.dart';

class _Choice {
  const _Choice(this.value, this.title, this.subtitle);

  final String value;
  final String title;
  final String subtitle;
}

const _tariffs = [
  _Choice('single', 'EPDK tek zamanlı', 'Günün her saati aynı fiyat'),
  _Choice('three', 'EPDK üç zamanlı', 'Gündüz, puant ve gece ayrı fiyat'),
  _Choice('ptf', "PTF'ye endeksli sözleşme", 'EPİAŞ saatlik piyasa fiyatı'),
  _Choice('single', 'Bilmiyorum', 'Tek zamanlı sayarız, sonra değiştirirsiniz'),
];

const _habits = [
  _Choice('night', 'Gece', "22:00'den sonra"),
  _Choice('day', 'Gündüz', "08:00'den sonra"),
  _Choice('evening', 'Akşam', "14:00'ten sonra"),
];

const _titles = [
  'Size nasıl hitap edelim?',
  'Pompanız kaç kilovat?',
  'Hangi tarifedesiniz?',
  'Pompayı şimdi ne zaman çalıştırıyorsunuz?',
];

class QuestionsScreen extends StatefulWidget {
  const QuestionsScreen({super.key, required this.session});

  final Session session;

  @override
  State<QuestionsScreen> createState() => _QuestionsScreenState();
}

class _QuestionsScreenState extends State<QuestionsScreen> {
  late final TextEditingController _name;
  late final List<int> _kwChoices;
  late final List<int> _hourChoices;
  late int _pumpKw;
  late int _pumpHours;
  late int _tariffIndex;
  late int _habitIndex;
  int _step = 0;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();

    final session = widget.session;
    final farm = session.user?.farm;

    _kwChoices = session.meta?.pumpKwChoices ?? const [];
    _hourChoices = session.meta?.pumpHourChoices ?? const [];
    _name = TextEditingController(text: session.user?.name ?? '');
    _pumpKw = _initial(_kwChoices, farm?.pumpKw, 75);
    _pumpHours = _initial(_hourChoices, farm?.pumpHours, 10);

    final tariff = _tariffs.indexWhere((c) => c.value == farm?.tariffType);
    final habit = _habits.indexWhere((c) => c.value == farm?.habit);

    _tariffIndex = tariff < 0 ? 0 : tariff;
    _habitIndex = habit < 0 ? 0 : habit;
  }

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  int _initial(List<int> choices, int? saved, int preferred) {
    if (saved != null && choices.contains(saved)) {
      return saved;
    }

    if (choices.contains(preferred) || choices.isEmpty) {
      return preferred;
    }

    return choices.first;
  }

  bool get _returning => widget.session.user?.onboarded ?? false;

  bool get _canContinue => _step != 0 || _name.text.trim().isNotEmpty;

  void _back() {
    if (_busy) {
      return;
    }

    if (_step > 0) {
      setState(() {
        _step--;
        _error = null;
      });
    } else if (_returning) {
      widget.session.showHome();
    }
  }

  Future<void> _next() async {
    FocusScope.of(context).unfocus();

    if (_step < _titles.length - 1) {
      setState(() => _step++);

      return;
    }

    setState(() {
      _busy = true;
      _error = null;
    });

    try {
      await widget.session.saveProfile(
        _name.text.trim(),
        Farm(
          pumpKw: _pumpKw,
          pumpHours: _pumpHours,
          tariffType: _tariffs[_tariffIndex].value,
          habit: _habits[_habitIndex].value,
        ),
      );
    } on ApiException catch (error) {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = error.message;
        });
      }
    }
  }

  List<Widget> _stepBody() {
    switch (_step) {
      case 0:
        return [
          AppTextField(
            controller: _name,
            label: 'Adınız',
            textCapitalization: TextCapitalization.words,
            maxLength: 40,
            onChanged: (_) => setState(() {}),
            onSubmitted: (_) {
              if (_canContinue) {
                _next();
              }
            },
          ),
        ];
      case 1:
        return [
          ChipRow(
            labels: [for (final kw in _kwChoices) '$kw'],
            selectedIndex: _kwChoices.indexOf(_pumpKw),
            onSelected: (i) => setState(() => _pumpKw = _kwChoices[i]),
          ),
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Text(
              'Günde kaç saat çalışıyor?',
              style: sans(16, weight: 600),
            ),
          ),
          ChipRow(
            labels: [for (final hours in _hourChoices) '$hours'],
            selectedIndex: _hourChoices.indexOf(_pumpHours),
            onSelected: (i) => setState(() => _pumpHours = _hourChoices[i]),
          ),
        ];
      case 2:
        return [
          for (var i = 0; i < _tariffs.length; i++)
            OptionCard(
              title: _tariffs[i].title,
              subtitle: _tariffs[i].subtitle,
              selected: i == _tariffIndex,
              onTap: () => setState(() => _tariffIndex = i),
            ),
        ];
      default:
        return [
          for (var i = 0; i < _habits.length; i++)
            OptionCard(
              title: _habits[i].title,
              subtitle: _habits[i].subtitle,
              selected: i == _habitIndex,
              onTap: () => setState(() => _habitIndex = i),
            ),
        ];
    }
  }

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    final last = _step == _titles.length - 1;
    final showBack = _step > 0 || _returning;

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) {
          _back();
        }
      },
      child: ScreenFrame(
        footer: FooterActions(
          back: showBack
              ? AppButton(
                  label: 'Geri',
                  kind: AppButtonKind.quiet,
                  onPressed: _back,
                )
              : null,
          primary: AppButton(
            label: last ? 'Planımı göster' : 'Devam',
            busy: _busy,
            onPressed: _canContinue ? _next : null,
          ),
        ),
        children: [
          Row(
            children: [
              for (var i = 0; i < _titles.length; i++) ...[
                if (i > 0) const SizedBox(width: 6),
                Expanded(
                  child: Container(
                    height: 4,
                    decoration: BoxDecoration(
                      color: i <= _step ? palette.accent : palette.line,
                      borderRadius: BorderRadius.circular(2),
                    ),
                  ),
                ),
              ],
            ],
          ),
          Text(
            'Soru ${_step + 1} / ${_titles.length}',
            style: sans(14, color: palette.inkSoft),
          ),
          Text(_titles[_step], style: serif(28)),
          ..._stepBody(),
          if (_error != null) Text(_error!, style: sans(15, weight: 600)),
        ],
      ),
    );
  }
}
