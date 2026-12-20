import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../api/models.dart';
import '../theme.dart';

// Sütunlar 12:00'den başlar, ertesi gün 11:00'de biter.
List<HourSlot> orderFromNoon(List<HourSlot> hourly) {
  final ordered = [...hourly];
  ordered.sort((a, b) => ((a.hour + 12) % 24).compareTo((b.hour + 12) % 24));

  return ordered;
}

class HourStrip extends StatefulWidget {
  const HourStrip({
    super.key,
    required this.hourly,
    this.reveal = false,
    this.hint,
  });

  final List<HourSlot> hourly;
  final bool reveal;

  // Verilirse sütunlara dokunulabilir ve altta okuma satırı çıkar.
  final String? hint;

  @override
  State<HourStrip> createState() => _HourStripState();
}

class _HourStripState extends State<HourStrip>
    with SingleTickerProviderStateMixin {
  static const _height = 96.0;
  static const _startDelayMs = 300;
  static const _stepMs = 70;
  static const _fadeMs = 420;

  late final AnimationController _controller;
  late List<HourSlot> _ordered;
  int? _selectedHour;
  bool _started = false;

  @override
  void initState() {
    super.initState();
    _ordered = orderFromNoon(widget.hourly);

    final onCount = _ordered.where((slot) => slot.on).length;

    _controller = AnimationController(
      vsync: this,
      duration: Duration(
        milliseconds: _startDelayMs + _stepMs * onCount + _fadeMs,
      ),
    );
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();

    if (_started) {
      return;
    }

    _started = true;

    if (widget.reveal && !MediaQuery.of(context).disableAnimations) {
      _controller.forward();
    } else {
      _controller.value = 1;
    }
  }

  @override
  void didUpdateWidget(HourStrip oldWidget) {
    super.didUpdateWidget(oldWidget);

    if (!identical(oldWidget.hourly, widget.hourly)) {
      _ordered = orderFromNoon(widget.hourly);
      _selectedHour = null;
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  Color _barColor(Palette palette, int onIndex) {
    final total = _controller.duration!.inMilliseconds;
    final elapsed = _controller.value * total;
    final progress = ((elapsed - _startDelayMs - _stepMs * onIndex) / _fadeMs)
        .clamp(0.0, 1.0);

    return Color.lerp(
      palette.barRest,
      palette.accent,
      Curves.ease.transform(progress),
    )!;
  }

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    final interactive = widget.hint != null;
    final maxRate = _ordered.fold<double>(
      0,
      (top, slot) => math.max(top, slot.rate),
    );
    final selected = _ordered
        .where((slot) => slot.hour == _selectedHour)
        .firstOrNull;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SizedBox(
          height: _height,
          child: AnimatedBuilder(
            animation: _controller,
            builder: (context, _) {
              var onIndex = 0;

              return Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  for (final slot in _ordered)
                    Expanded(
                      child: _Bar(
                        height: maxRate <= 0
                            ? 6
                            : math.max(6, _height * slot.rate / maxRate),
                        color: slot.on
                            ? _barColor(palette, onIndex++)
                            : palette.barRest,
                        marked: slot.hour == _selectedHour,
                        markColor: palette.ink,
                        label: slot.label,
                        onTap: interactive
                            ? () => setState(() => _selectedHour = slot.hour)
                            : null,
                      ),
                    ),
                ],
              );
            },
          ),
        ),
        Container(
          decoration: BoxDecoration(
            border: Border(top: BorderSide(color: palette.line)),
          ),
          padding: const EdgeInsets.only(top: 6),
          child: Row(
            children: [
              for (final label in const ['12:00', '18:00', '00:00', '06:00'])
                Expanded(
                  child: Text(
                    label,
                    style: sans(13, color: palette.inkSoft, tabular: true),
                  ),
                ),
            ],
          ),
        ),
        if (interactive)
          Padding(
            padding: const EdgeInsets.only(top: 10),
            child: Text(
              selected?.label ?? widget.hint!,
              style: sans(
                14,
                color: selected == null ? palette.inkSoft : palette.ink,
              ),
            ),
          ),
      ],
    );
  }
}

class _Bar extends StatelessWidget {
  const _Bar({
    required this.height,
    required this.color,
    required this.marked,
    required this.markColor,
    required this.label,
    required this.onTap,
  });

  final double height;
  final Color color;
  final bool marked;
  final Color markColor;
  final String label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final bar = Align(
      alignment: Alignment.bottomCenter,
      child: Container(
        height: height,
        margin: const EdgeInsets.symmetric(horizontal: 1),
        decoration: BoxDecoration(
          color: color,
          border: marked
              ? Border(top: BorderSide(color: markColor, width: 3))
              : null,
          borderRadius: marked
              ? null
              : const BorderRadius.vertical(top: Radius.circular(4)),
        ),
      ),
    );

    if (onTap == null) {
      return bar;
    }

    return Semantics(
      button: true,
      label: label,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: bar,
      ),
    );
  }
}
