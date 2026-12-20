import 'package:flutter/material.dart';

import '../theme.dart';
import 'app_card.dart';

class ScreenFrame extends StatelessWidget {
  const ScreenFrame({
    super.key,
    required this.children,
    this.footer,
    this.gap = 16,
  });

  final List<Widget> children;
  final Widget? footer;
  final double gap;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(gutter, 28, gutter, 24),
                children: withGaps(children, gap),
              ),
            ),
            if (footer != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(gutter, 8, gutter, 20),
                child: footer,
              ),
          ],
        ),
      ),
    );
  }
}

class FooterActions extends StatelessWidget {
  const FooterActions({super.key, this.back, required this.primary});

  final Widget? back;
  final Widget primary;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        if (back != null) ...[back!, const SizedBox(width: 8)],
        Expanded(child: primary),
      ],
    );
  }
}
