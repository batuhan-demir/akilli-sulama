import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:phosphor_flutter/phosphor_flutter.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../format.dart';
import '../state/home_controller.dart';
import '../state/session.dart';
import '../theme.dart';
import '../widgets/app_button.dart';
import '../widgets/app_card.dart';
import '../widgets/error_retry.dart';
import '../widgets/hour_strip.dart';
import '../widgets/sheet.dart';
import 'settings_sheet.dart';

class PlanScreen extends StatefulWidget {
  const PlanScreen({
    super.key,
    required this.session,
    required this.controller,
  });

  final Session session;
  final HomeController controller;

  @override
  State<PlanScreen> createState() => _PlanScreenState();
}

class _PlanScreenState extends State<PlanScreen> {
  Plan? _plan;
  String? _error;
  bool _loading = false;
  String? _requestedDate;
  int _revision = 0;
  int _ticket = 0;

  @override
  void initState() {
    super.initState();
    widget.controller.addListener(_onControllerChange);
    widget.session.addListener(_onSessionChange);
    _load();
  }

  @override
  void dispose() {
    widget.controller.removeListener(_onControllerChange);
    widget.session.removeListener(_onSessionChange);
    super.dispose();
  }

  void _onControllerChange() {
    if (widget.controller.planDate != _requestedDate) {
      _load();
    }
  }

  void _onSessionChange() {
    if (widget.session.farmRevision != _revision) {
      _load();
    }
  }

  Future<void> _load() async {
    final date = widget.controller.planDate;
    final ticket = ++_ticket;

    _requestedDate = date;
    _revision = widget.session.farmRevision;

    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      final plan = await widget.session.api.plan(date: date);

      if (!mounted || ticket != _ticket) {
        return;
      }

      widget.controller.shownDate = plan.date;
      setState(() {
        _plan = plan;
        _loading = false;
      });
    } on ApiException catch (error) {
      if (!mounted || ticket != _ticket) {
        return;
      }

      if (error.isUnauthorized) {
        widget.session.logout();

        return;
      }

      setState(() {
        _error = error.message;
        _loading = false;
      });
    }
  }

  void _openSettings() {
    showAppSheet<void>(
      context,
      builder: (_) => SettingsSheet(session: widget.session),
    );
  }

  Future<void> _copyMessage(String message) async {
    await Clipboard.setData(ClipboardData(text: message));

    if (mounted) {
      showToast(context, 'Mesaj kopyalandı');
    }
  }

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    final plan = _plan;
    final name = widget.session.user?.name;
    final greeting = name == null || name.isEmpty
        ? 'Merhaba'
        : 'Merhaba, $name';

    return Stack(
      children: [
        ListView(
          padding: const EdgeInsets.fromLTRB(gutter, 28, gutter, 96),
          children: withGaps([
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(greeting, style: serif(28)),
                      if (plan != null && plan.tariffName.isNotEmpty)
                        Padding(
                          padding: const EdgeInsets.only(top: 4),
                          child: NoteText(plan.tariffName),
                        ),
                    ],
                  ),
                ),
                const SizedBox(width: 12),
                SquareIconButton(
                  icon: PhosphorIconsRegular.slidersHorizontal,
                  label: 'Ayarlar',
                  onPressed: _openSettings,
                ),
              ],
            ),
            if (_error != null)
              ErrorRetry(message: _error!, onRetry: _load)
            else if (plan != null)
              ..._content(palette, plan),
          ], 16),
        ),
        if (_loading)
          const Positioned(
            top: 0,
            left: 0,
            right: 0,
            child: LinearProgressIndicator(minHeight: 2),
          ),
      ],
    );
  }

  List<Widget> _content(Palette palette, Plan plan) {
    final controller = widget.controller;
    final soil = plan.soil;
    final forecast = plan.forecast;
    final saving = plan.saving ?? 0;

    return [
      Row(
        children: [
          SquareIconButton(
            icon: PhosphorIconsRegular.caretLeft,
            label: 'Önceki gün',
            onPressed: plan.previousDay == null
                ? null
                : () => controller.openDay(plan.previousDay!),
          ),
          Expanded(
            child: Column(
              children: [
                Text(
                  plan.dayLabel,
                  textAlign: TextAlign.center,
                  style: sans(17, weight: 600, height: 1.3),
                ),
                Text('gösterim günü', style: sans(13, color: palette.inkSoft)),
              ],
            ),
          ),
          SquareIconButton(
            icon: PhosphorIconsRegular.caretRight,
            label: 'Sonraki gün',
            onPressed: plan.nextDay == null
                ? null
                : () => controller.openDay(plan.nextDay!),
          ),
        ],
      ),
      Container(
        padding: const EdgeInsets.all(20),
        decoration: BoxDecoration(
          color: palette.accent,
          borderRadius: BorderRadius.circular(radiusL),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(plan.statement, style: serif(31, color: palette.onAccent)),
            if (plan.detail.isNotEmpty) ...[
              const SizedBox(height: 8),
              Text(plan.detail, style: sans(16, color: palette.onAccent)),
            ],
            if (plan.cta == 'season') ...[
              const SizedBox(height: 12),
              AppButton(
                label: 'Sezon hesabını gör',
                kind: AppButtonKind.onHero,
                onPressed: () => controller.openTab(HomeController.seasonTab),
              ),
            ],
          ],
        ),
      ),
      if (plan.tariffType != 'single' && plan.planCost != null)
        AppCard(
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: _Money(
                    value: formatTl(plan.planCost!),
                    label: 'bu planla günlük elektrik',
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: saving >= 1
                      ? _Money(value: formatTl(saving), label: plan.savingLabel)
                      : const _Money(
                          value: 'Hazırsınız',
                          label: 'zaten en ucuz saatlerdesiniz',
                        ),
                ),
              ],
            ),
          ],
        ),
      if (plan.hourly.isNotEmpty)
        AppCard(
          children: [
            HourStrip(
              hourly: plan.hourly,
              hint:
                  'Renkli sütunlar pompanın çalışacağı saatler. '
                  'Sütuna dokunun.',
            ),
          ],
        ),
      if (forecast != null)
        AppCard(
          children: [
            const CardTitle(
              icon: PhosphorIconsRegular.chartLineUp,
              text: 'Sonraki günler: model tahmini',
            ),
            if (forecast.note.isNotEmpty) NoteText(forecast.note),
            for (final item in forecast.items) _ForecastRow(item: item),
            if (forecast.footnote.isNotEmpty) NoteText(forecast.footnote),
          ],
        ),
      if (soil != null)
        AppCard(
          children: [
            const CardTitle(icon: PhosphorIconsRegular.drop, text: 'Tarla'),
            Text(soil.status, style: serif(24)),
            if (soil.detail.isNotEmpty) Text(soil.detail, style: sans(16)),
            if (!soil.irrigate) ...[
              _Meter(fraction: soil.remainingPct / 100),
              NoteText(
                'Sulama eşiğine kalan pay: %${soil.remainingPct.round()}',
              ),
            ],
            if (soil.note.isNotEmpty) NoteText(soil.note),
          ],
        ),
      if (plan.message.isNotEmpty)
        AppCard(
          children: [
            const CardTitle(text: 'Size gidecek mesaj'),
            Container(
              padding: const EdgeInsets.only(left: 12),
              decoration: BoxDecoration(
                border: Border(left: BorderSide(color: palette.line, width: 3)),
              ),
              child: Text(plan.message, style: sans(16)),
            ),
            AppButton(
              label: 'Mesajı kopyala',
              kind: AppButtonKind.quiet,
              icon: PhosphorIconsRegular.copy,
              onPressed: () => _copyMessage(plan.message),
            ),
            const NoteText(
              'Hazır şablon. Mesajı yapay zekâyla yazdırma sonraki adım.',
            ),
          ],
        ),
    ];
  }
}

class _Money extends StatelessWidget {
  const _Money({required this.value, required this.label});

  final String value;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          value,
          style: serif(26).copyWith(
            fontFeatures: const [
              FontFeature.disable('liga'),
              FontFeature.disable('clig'),
              FontFeature.tabularFigures(),
            ],
          ),
        ),
        const SizedBox(height: 2),
        NoteText(label),
      ],
    );
  }
}

class _ForecastRow extends StatelessWidget {
  const _ForecastRow({required this.item});

  final ForecastItem item;

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;

    return Container(
      padding: const EdgeInsets.only(top: 10),
      decoration: BoxDecoration(
        border: Border(top: BorderSide(color: palette.line)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 92,
            child: Text(item.dayLabel, style: sans(15, weight: 600)),
          ),
          Expanded(
            child: Text(item.rangesText, style: sans(15, tabular: true)),
          ),
          if (item.hits != null) ...[
            const SizedBox(width: 8),
            Text(
              item.of == null ? '${item.hits}' : '${item.hits}/${item.of}',
              style: sans(14, color: palette.inkSoft, tabular: true),
            ),
          ],
        ],
      ),
    );
  }
}

class _Meter extends StatelessWidget {
  const _Meter({required this.fraction});

  final double fraction;

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;

    return Container(
      height: 8,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        border: Border.all(color: palette.line),
        borderRadius: BorderRadius.circular(4),
      ),
      child: FractionallySizedBox(
        alignment: Alignment.centerLeft,
        widthFactor: fraction.clamp(0.0, 1.0),
        child: ColoredBox(color: palette.accent),
      ),
    );
  }
}
