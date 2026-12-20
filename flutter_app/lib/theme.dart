import 'package:flutter/material.dart';

class Palette extends ThemeExtension<Palette> {
  const Palette({
    required this.paper,
    required this.surface,
    required this.ink,
    required this.inkSoft,
    required this.line,
    required this.accent,
    required this.onAccent,
    required this.barRest,
  });

  static const light = Palette(
    paper: Color(0xFFF1F3EE),
    surface: Color(0xFFFBFCF9),
    ink: Color(0xFF17201B),
    inkSoft: Color(0xFF55635A),
    line: Color(0xFFD3DAD0),
    accent: Color(0xFF1D6A49),
    onAccent: Color(0xFFF7FAF5),
    barRest: Color(0xFFC5CDC3),
  );

  static const dark = Palette(
    paper: Color(0xFF0F1518),
    surface: Color(0xFF182125),
    ink: Color(0xFFEDF1EC),
    inkSoft: Color(0xFFA0B0A8),
    line: Color(0xFF2C393E),
    accent: Color(0xFFE2A84B),
    onAccent: Color(0xFF1A1408),
    barRest: Color(0xFF3A4A51),
  );

  final Color paper;
  final Color surface;
  final Color ink;
  final Color inkSoft;
  final Color line;
  final Color accent;
  final Color onAccent;
  final Color barRest;

  @override
  Palette copyWith() => this;

  @override
  Palette lerp(ThemeExtension<Palette>? other, double t) {
    return other is Palette && t >= 0.5 ? other : this;
  }
}

extension PaletteContext on BuildContext {
  Palette get palette => Theme.of(this).extension<Palette>()!;
}

const double gutter = 20;
const double radiusM = 12;
const double radiusL = 16;

FontWeight _weight(int value) => FontWeight.values[(value ~/ 100) - 1];

TextStyle sans(
  double size, {
  int weight = 400,
  Color? color,
  double height = 1.45,
  bool tabular = false,
}) {
  return TextStyle(
    fontFamily: 'Inter',
    fontSize: size,
    fontWeight: _weight(weight),
    fontVariations: [FontVariation('wght', weight.toDouble())],
    fontFeatures: tabular ? const [FontFeature.tabularFigures()] : null,
    color: color,
    height: height,
    letterSpacing: 0,
  );
}

// Bitişik harfler kapalı: Türkçede "fi" noktasız görünüyor.
TextStyle serif(double size, {Color? color, double height = 1.15}) {
  return TextStyle(
    fontFamily: 'Newsreader',
    fontSize: size,
    fontWeight: FontWeight.w500,
    fontVariations: [
      const FontVariation('wght', 500),
      FontVariation('opsz', size.clamp(6, 72).toDouble()),
    ],
    fontFeatures: const [
      FontFeature.disable('liga'),
      FontFeature.disable('clig'),
    ],
    color: color,
    height: height,
    letterSpacing: 0,
  );
}

ThemeData buildTheme(Palette palette, Brightness brightness) {
  final scheme =
      ColorScheme.fromSeed(
        seedColor: palette.accent,
        brightness: brightness,
      ).copyWith(
        primary: palette.accent,
        onPrimary: palette.onAccent,
        surface: palette.surface,
        onSurface: palette.ink,
        surfaceTint: Colors.transparent,
        outline: palette.line,
      );
  final body = sans(16, color: palette.ink);

  return ThemeData(
    useMaterial3: true,
    brightness: brightness,
    colorScheme: scheme,
    scaffoldBackgroundColor: palette.paper,
    fontFamily: 'Inter',
    textTheme: TextTheme(bodyLarge: body, bodyMedium: body, bodySmall: body),
    splashFactory: NoSplash.splashFactory,
    highlightColor: palette.line.withValues(alpha: 0.35),
    iconTheme: IconThemeData(color: palette.ink, size: 22),
    progressIndicatorTheme: ProgressIndicatorThemeData(
      color: palette.accent,
      linearTrackColor: palette.line,
    ),
    textSelectionTheme: TextSelectionThemeData(
      cursorColor: palette.accent,
      selectionColor: palette.accent.withValues(alpha: 0.25),
      selectionHandleColor: palette.accent,
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: palette.paper,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      modalElevation: 0,
      modalBarrierColor: palette.ink.withValues(alpha: 0.45),
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(radiusL)),
      ),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: palette.ink,
      elevation: 0,
      contentTextStyle: sans(16, weight: 500, color: palette.paper),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(radiusM),
      ),
    ),
    extensions: [palette],
  );
}
