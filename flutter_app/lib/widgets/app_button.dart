import 'package:flutter/material.dart';

import '../theme.dart';

enum AppButtonKind { primary, quiet, text, onHero }

class AppButton extends StatelessWidget {
  const AppButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.kind = AppButtonKind.primary,
    this.icon,
    this.busy = false,
  });

  final String label;
  final VoidCallback? onPressed;
  final AppButtonKind kind;
  final IconData? icon;
  final bool busy;

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    final (background, foreground, border) = switch (kind) {
      AppButtonKind.primary => (
        palette.accent,
        palette.onAccent,
        palette.accent,
      ),
      AppButtonKind.quiet => (Colors.transparent, palette.ink, palette.line),
      AppButtonKind.text => (
        Colors.transparent,
        palette.inkSoft,
        Colors.transparent,
      ),
      AppButtonKind.onHero => (
        palette.onAccent,
        palette.accent,
        palette.onAccent,
      ),
    };
    final isText = kind == AppButtonKind.text;
    final shape = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(radiusM),
      side: BorderSide(color: border),
    );

    return Opacity(
      opacity: onPressed == null ? 0.45 : 1,
      child: Material(
        color: background,
        shape: shape,
        child: InkWell(
          customBorder: shape,
          onTap: busy ? null : onPressed,
          child: Container(
            constraints: BoxConstraints(minHeight: isText ? 44 : 52),
            alignment: Alignment.center,
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (busy) ...[
                  SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: foreground,
                    ),
                  ),
                  const SizedBox(width: 10),
                ] else if (icon != null) ...[
                  Icon(icon, size: 22, color: foreground),
                  const SizedBox(width: 8),
                ],
                Flexible(
                  child: Text(
                    label,
                    textAlign: TextAlign.center,
                    style: sans(
                      isText ? 16 : 17,
                      weight: isText ? 500 : 600,
                      color: foreground,
                      height: 1.2,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class SquareIconButton extends StatelessWidget {
  const SquareIconButton({
    super.key,
    required this.icon,
    required this.label,
    required this.onPressed,
  });

  final IconData icon;
  final String label;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    final shape = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(radiusM),
      side: BorderSide(color: palette.line),
    );

    return Semantics(
      container: true,
      button: true,
      label: label,
      child: Opacity(
        opacity: onPressed == null ? 0.35 : 1,
        child: Material(
          color: palette.surface,
          shape: shape,
          child: InkWell(
            customBorder: shape,
            onTap: onPressed,
            child: SizedBox(
              width: 44,
              height: 44,
              child: Icon(icon, size: 22, color: palette.ink),
            ),
          ),
        ),
      ),
    );
  }
}
