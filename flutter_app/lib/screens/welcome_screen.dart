import 'package:flutter/material.dart';
import 'package:phosphor_flutter/phosphor_flutter.dart';

import '../state/session.dart';
import '../theme.dart';
import '../widgets/app_button.dart';
import '../widgets/app_card.dart';
import '../widgets/hour_strip.dart';
import '../widgets/screen_frame.dart';

class WelcomeScreen extends StatelessWidget {
  const WelcomeScreen({super.key, required this.session});

  final Session session;

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    final demo = session.meta?.demo;

    return ScreenFrame(
      footer: AppButton(label: 'Başlayalım', onPressed: session.showPhone),
      children: [
        Row(
          children: [
            Icon(PhosphorIconsRegular.drop, size: 22, color: palette.accent),
            const SizedBox(width: 8),
            Text('Noria', style: sans(16, weight: 600, color: palette.accent)),
          ],
        ),
        Text(
          'Pompanız hangi saatte çalışsın, biz söyleyelim.',
          style: serif(33),
        ),
        Text(
          'EPİAŞ yarının saatlik elektrik fiyatını (PTF) bugünden açıklar. '
          'En ucuz saatleri seçer, size tek mesajla bildiririz.',
          style: sans(17, color: palette.inkSoft),
        ),
        Row(
          children: [
            Image.asset('assets/maskot/shann-merhaba.png', width: 88),
            const SizedBox(width: 14),
            Expanded(
              child: Text(
                'Merhaba, ben Shann. Pompanızın en ucuz saatlerini ben bulurum.',
                style: serif(19),
              ),
            ),
          ],
        ),
        if (demo != null && demo.hourly.isNotEmpty)
          AppCard(
            children: [
              HourStrip(hourly: demo.hourly, reveal: true),
              Text('Yarın pompa: ${demo.rangesText}', style: serif(22)),
            ],
          ),
      ],
    );
  }
}
