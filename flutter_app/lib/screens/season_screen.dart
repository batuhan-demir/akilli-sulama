import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:phosphor_flutter/phosphor_flutter.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../format.dart';
import '../state/session.dart';
import '../theme.dart';
import '../widgets/app_card.dart';
import '../widgets/error_retry.dart';
import '../widgets/sheet.dart';

class SeasonScreen extends StatefulWidget {
  const SeasonScreen({super.key, required this.session});

  final Session session;

  @override
  State<SeasonScreen> createState() => _SeasonScreenState();
}

class _SeasonScreenState extends State<SeasonScreen> {
  Season? _season;
  String? _error;
  bool _loading = false;
  int _revision = 0;
  int _ticket = 0;

  @override
  void initState() {
    super.initState();
    widget.session.addListener(_onSessionChange);
    _load();
  }

  @override
  void dispose() {
    widget.session.removeListener(_onSessionChange);
    super.dispose();
  }

  void _onSessionChange() {
    if (widget.session.farmRevision != _revision) {
      _load();
    }
  }

  Future<void> _load() async {
    final ticket = ++_ticket;

    _revision = widget.session.farmRevision;

    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      final season = await widget.session.api.season();

      if (!mounted || ticket != _ticket) {
        return;
      }

      setState(() {
        _season = season;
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

  void _openSources(List<String> sources) {
    showAppSheet<void>(
      context,
      builder: (context) {
        return SheetBody(
          children: [
            const SheetHead(title: 'Nasıl hesapladık'),
            const SizedBox(height: 14),
            for (final source in sources)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Padding(
                      padding: const EdgeInsets.only(top: 9, right: 10),
                      child: Container(
                        width: 5,
                        height: 5,
                        decoration: BoxDecoration(
                          color: context.palette.ink,
                          shape: BoxShape.circle,
                        ),
                      ),
                    ),
                    Expanded(child: Text(source, style: sans(15))),
                  ],
                ),
              ),
          ],
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final season = _season;

    return Stack(
      children: [
        ListView(
          padding: const EdgeInsets.fromLTRB(gutter, 28, gutter, 96),
          children: withGaps([
            Text('Aynı su, sezonda kaça mal olur?', style: serif(28)),
            if (_error != null)
              ErrorRetry(message: _error!, onRetry: _load)
            else if (season != null)
              ..._content(context.palette, season),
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

  List<Widget> _content(Palette palette, Season season) {
    final caution = season.ptfCaution;
    final backtest = season.backtest;
    final pondNote = season.pondNote;
    final maxCost = season.options.fold<double>(
      0,
      (top, option) => math.max(top, option.cost),
    );

    return [
      if (season.note.isNotEmpty) NoteText(season.note),
      if (season.options.isNotEmpty)
        AppCard(
          gap: 14,
          children: [
            for (final option in season.options)
              _OptionRow(option: option, maxCost: maxCost),
          ],
        ),
      if (season.takeaway.isNotEmpty)
        Text(season.takeaway, style: serif(22, height: 1.25)),
      if (pondNote != null && pondNote.isNotEmpty)
        Text(pondNote, style: sans(16)),
      if (caution != null)
        AppCard(
          children: [
            CardTitle(icon: PhosphorIconsRegular.info, text: caution.title),
            Text(caution.text, style: sans(15, color: palette.inkSoft)),
          ],
        ),
      if (backtest != null)
        AppCard(
          children: [
            const CardTitle(
              icon: PhosphorIconsRegular.chartLineUp,
              text: 'Sezon öncesi tahmin modeli',
            ),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: _Rate(
                    value: backtest.model,
                    label: 'model, bir yıl önceden',
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: _Rate(
                    value: backtest.knownPrice,
                    label: 'fiyat bilinerek',
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: _Rate(
                    value: backtest.lastYearRule,
                    label: 'geçen yılın profili',
                  ),
                ),
              ],
            ),
            if (backtest.note.isNotEmpty) NoteText(backtest.note),
          ],
        ),
      if (season.sources.isNotEmpty)
        _LinkRow(
          title: 'Nasıl hesapladık',
          subtitle: 'Kaynaklar ve varsayımlar',
          onTap: () => _openSources(season.sources),
        ),
    ];
  }
}

class _OptionRow extends StatelessWidget {
  const _OptionRow({required this.option, required this.maxCost});

  final SeasonOption option;
  final double maxCost;

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    final share = maxCost <= 0 ? 0.0 : option.cost / maxCost;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(child: Text(option.label, style: sans(15))),
            const SizedBox(width: 12),
            Text(
              formatTl(option.cost),
              style: sans(15, weight: 600, tabular: true),
            ),
          ],
        ),
        const SizedBox(height: 6),
        FractionallySizedBox(
          alignment: Alignment.centerLeft,
          widthFactor: share.clamp(0.02, 1.0),
          child: Container(
            height: 14,
            decoration: BoxDecoration(
              color: option.best ? palette.accent : palette.barRest,
              borderRadius: const BorderRadius.horizontal(
                right: Radius.circular(4),
              ),
            ),
          ),
        ),
        if (option.current || option.best) ...[
          const SizedBox(height: 6),
          Wrap(
            spacing: 12,
            children: [
              if (option.current)
                Text('Şimdi buradasınız', style: sans(13, weight: 600)),
              if (option.best) Text('En ucuz', style: sans(13, weight: 600)),
            ],
          ),
        ],
      ],
    );
  }
}

class _Rate extends StatelessWidget {
  const _Rate({required this.value, required this.label});

  final double? value;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          value == null ? '-' : formatPercent(value!),
          style: sans(18, weight: 600, tabular: true),
        ),
        Text(label, style: sans(13, color: context.palette.inkSoft)),
      ],
    );
  }
}

class _LinkRow extends StatelessWidget {
  const _LinkRow({
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    final shape = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(radiusL),
      side: BorderSide(color: palette.line),
    );

    return Material(
      color: palette.surface,
      shape: shape,
      child: InkWell(
        customBorder: shape,
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
          child: Row(
            children: [
              Icon(PhosphorIconsRegular.info, size: 24, color: palette.ink),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title, style: sans(16, weight: 600)),
                    Text(subtitle, style: sans(14, color: palette.inkSoft)),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Icon(
                PhosphorIconsRegular.caretRight,
                size: 20,
                color: palette.ink,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
