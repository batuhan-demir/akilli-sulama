import 'package:flutter/material.dart';
import 'package:phosphor_flutter/phosphor_flutter.dart';

import '../format.dart';
import '../state/session.dart';
import '../theme.dart';
import '../widgets/app_button.dart';
import '../widgets/app_card.dart';
import '../widgets/choices.dart';
import '../widgets/sheet.dart';

class SettingsSheet extends StatelessWidget {
  const SettingsSheet({super.key, required this.session});

  final Session session;

  static const _modes = [ThemeMode.system, ThemeMode.light, ThemeMode.dark];

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: session,
      builder: (context, _) {
        final palette = context.palette;
        final user = session.user;
        final farm = user?.farm;
        final name = user?.name ?? '';

        return SheetBody(
          children: withGaps([
            const SheetHead(title: 'Ayarlar'),
            AppCard(
              gap: 2,
              children: [
                if (name.isNotEmpty) Text(name, style: sans(17, weight: 600)),
                Text(
                  user?.phoneLabel ?? '',
                  style: sans(15, color: palette.inkSoft, tabular: true),
                ),
              ],
            ),
            if (farm != null)
              AppCard(
                gap: 4,
                children: [
                  const CardTitle(
                    icon: PhosphorIconsRegular.drop,
                    text: 'Çiftlik',
                  ),
                  Text(
                    '${farm.pumpKw} kW pompa, günde ${farm.pumpHours} saat',
                    style: sans(16),
                  ),
                  Text(tariffLabel(farm.tariffType), style: sans(16)),
                  Text(
                    'Şimdiki alışkanlık: ${habitLabel(farm.habit)}',
                    style: sans(15, color: palette.inkSoft),
                  ),
                ],
              ),
            AppButton(
              label: 'Soruları yeniden yanıtla',
              kind: AppButtonKind.quiet,
              onPressed: () {
                Navigator.of(context).pop();
                session.showQuestions();
              },
            ),
            Row(
              children: [
                Icon(
                  PhosphorIconsRegular.moonStars,
                  size: 22,
                  color: palette.ink,
                ),
                const SizedBox(width: 8),
                Text('Görünüm', style: sans(16, weight: 600)),
              ],
            ),
            ChipRow(
              labels: const ['Sistem', 'Açık', 'Koyu'],
              fontSize: 16,
              selectedIndex: _modes.indexOf(session.themeMode),
              onSelected: (i) => session.setThemeMode(_modes[i]),
            ),
            AppButton(
              label: 'Çıkış yap',
              kind: AppButtonKind.text,
              onPressed: () {
                Navigator.of(context).pop();
                session.logout();
              },
            ),
          ], 14),
        );
      },
    );
  }
}
