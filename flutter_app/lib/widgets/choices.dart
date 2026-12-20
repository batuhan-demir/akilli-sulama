import 'package:flutter/material.dart';

import '../theme.dart';

class ChoiceChipBox extends StatelessWidget {
  const ChoiceChipBox({
    super.key,
    required this.label,
    required this.selected,
    required this.onTap,
    this.fontSize = 18,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;
  final double fontSize;

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    final shape = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(radiusM),
      side: BorderSide(
        color: selected ? palette.accent : palette.line,
        width: selected ? 2 : 1,
      ),
    );

    return Semantics(
      button: true,
      selected: selected,
      child: Material(
        color: palette.surface,
        shape: shape,
        child: InkWell(
          customBorder: shape,
          onTap: onTap,
          child: Container(
            constraints: const BoxConstraints(minHeight: 52),
            alignment: Alignment.center,
            padding: const EdgeInsets.symmetric(horizontal: 6),
            child: Text(
              label,
              textAlign: TextAlign.center,
              style: sans(
                fontSize,
                weight: selected ? 600 : 500,
                tabular: true,
                height: 1.2,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class ChipRow extends StatelessWidget {
  const ChipRow({
    super.key,
    required this.labels,
    required this.selectedIndex,
    required this.onSelected,
    this.fontSize = 18,
  });

  final List<String> labels;
  final int? selectedIndex;
  final ValueChanged<int> onSelected;
  final double fontSize;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        for (var i = 0; i < labels.length; i++) ...[
          if (i > 0) const SizedBox(width: 8),
          Expanded(
            child: ChoiceChipBox(
              label: labels[i],
              selected: i == selectedIndex,
              onTap: () => onSelected(i),
              fontSize: fontSize,
            ),
          ),
        ],
      ],
    );
  }
}

class OptionCard extends StatelessWidget {
  const OptionCard({
    super.key,
    required this.title,
    required this.subtitle,
    required this.selected,
    required this.onTap,
  });

  final String title;
  final String subtitle;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    final shape = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(radiusL),
      side: BorderSide(
        color: selected ? palette.accent : palette.line,
        width: selected ? 2 : 1,
      ),
    );

    return Semantics(
      button: true,
      selected: selected,
      child: Material(
        color: palette.surface,
        shape: shape,
        child: InkWell(
          customBorder: shape,
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(title, style: sans(18, weight: 600, height: 1.3)),
                const SizedBox(height: 2),
                Text(subtitle, style: sans(15, color: palette.inkSoft)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
