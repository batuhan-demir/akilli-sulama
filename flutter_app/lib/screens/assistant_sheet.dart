import 'package:flutter/material.dart';
import 'package:phosphor_flutter/phosphor_flutter.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../state/home_controller.dart';
import '../state/session.dart';
import '../theme.dart';
import '../widgets/app_button.dart';
import '../widgets/sheet.dart';

class _Message {
  _Message({
    required this.fromUser,
    required this.text,
    this.engine,
    this.action,
  });

  final bool fromUser;
  final String text;
  final String? engine;
  final AssistantAction? action;
  bool actionBusy = false;
  bool actionDone = false;
}

class AssistantSheet extends StatefulWidget {
  const AssistantSheet({
    super.key,
    required this.session,
    required this.controller,
  });

  final Session session;
  final HomeController controller;

  @override
  State<AssistantSheet> createState() => _AssistantSheetState();
}

class _AssistantSheetState extends State<AssistantSheet> {
  static const _historyLimit = 12;

  final _input = TextEditingController();
  final _scroll = ScrollController();
  final _messages = <_Message>[];
  List<String> _suggestions = const [];
  bool _starting = true;
  bool _waiting = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadStarters();
  }

  @override
  void dispose() {
    _input.dispose();
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _loadStarters() async {
    setState(() {
      _starting = true;
      _error = null;
    });

    try {
      final starters = await widget.session.api.assistantStarters();

      if (!mounted) {
        return;
      }

      setState(() {
        _starting = false;
        _suggestions = starters.suggestions;

        if (starters.greeting.isNotEmpty) {
          _messages.add(_Message(fromUser: false, text: starters.greeting));
        }
      });
    } on ApiException catch (error) {
      if (mounted) {
        setState(() {
          _starting = false;
          _error = error.message;
        });
      }
    }
  }

  Future<void> _send(String raw) async {
    final text = raw.trim();

    if (text.isEmpty || _waiting) {
      return;
    }

    final recent = _messages.length > _historyLimit
        ? _messages.sublist(_messages.length - _historyLimit)
        : _messages;
    final history = [
      for (final message in recent)
        {'role': message.fromUser ? 'user' : 'assistant', 'text': message.text},
    ];

    _input.clear();
    setState(() {
      _messages.add(_Message(fromUser: true, text: text));
      _waiting = true;
      _error = null;
    });
    _scrollToEnd();

    try {
      final reply = await widget.session.api.askAssistant(
        message: text,
        history: history,
        date: widget.controller.shownDate,
      );

      if (!mounted) {
        return;
      }

      setState(() {
        _waiting = false;
        _messages.add(
          _Message(
            fromUser: false,
            text: reply.reply,
            engine: reply.engine,
            action: reply.action,
          ),
        );

        if (reply.suggestions.isNotEmpty) {
          _suggestions = reply.suggestions;
        }
      });
    } on ApiException catch (error) {
      if (!mounted) {
        return;
      }

      setState(() {
        _waiting = false;
        _error = error.message;
      });
    }

    _scrollToEnd();
  }

  void _scrollToEnd() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scroll.hasClients) {
        _scroll.animateTo(
          _scroll.position.maxScrollExtent,
          duration: const Duration(milliseconds: 200),
          curve: Curves.easeOut,
        );
      }
    });
  }

  Future<void> _runAction(_Message message) async {
    final action = message.action!;
    final session = widget.session;
    final controller = widget.controller;

    switch (action.type) {
      case 'navigate':
        Navigator.of(context).pop();
        controller.openTab(
          action.screen == 'season'
              ? HomeController.seasonTab
              : HomeController.planTab,
        );
      case 'showDay':
        Navigator.of(context).pop();
        controller.openDay(action.date!);
      case 'updateFarm':
        setState(() => message.actionBusy = true);

        try {
          await session.saveProfile(session.user?.name ?? '', action.farm!);

          if (mounted) {
            setState(() {
              message.actionBusy = false;
              message.actionDone = true;
            });
          }
        } on ApiException catch (error) {
          if (mounted) {
            setState(() {
              message.actionBusy = false;
              _error = error.message;
            });
          }
        }
    }
  }

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    final media = MediaQuery.of(context);
    final keyboard = media.viewInsets.bottom + media.padding.bottom;
    final height = (media.size.height * 0.9 - keyboard).clamp(
      260.0,
      double.infinity,
    );

    return Padding(
      padding: EdgeInsets.only(bottom: keyboard),
      child: SizedBox(
        height: height,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Padding(
              padding: EdgeInsets.fromLTRB(gutter, 20, gutter, 12),
              child: SheetHead(
                title: 'Shann',
                avatar: 'assets/maskot/shann-merhaba.png',
              ),
            ),
            if (_starting) const LinearProgressIndicator(minHeight: 2),
            Expanded(
              child: ListView(
                controller: _scroll,
                padding: const EdgeInsets.fromLTRB(gutter, 4, gutter, 12),
                children: [
                  for (final message in _messages)
                    _Bubble(
                      message: message,
                      onAction: () => _runAction(message),
                    ),
                  if (_waiting)
                    Padding(
                      padding: const EdgeInsets.only(top: 4, bottom: 8),
                      child: Text(
                        'Yazıyor...',
                        style: sans(14, color: palette.inkSoft),
                      ),
                    ),
                  if (_error != null)
                    Padding(
                      padding: const EdgeInsets.only(top: 4, bottom: 8),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(_error!, style: sans(15, weight: 600)),
                          if (_messages.isEmpty)
                            AppButton(
                              label: 'Yeniden dene',
                              kind: AppButtonKind.text,
                              onPressed: _loadStarters,
                            ),
                        ],
                      ),
                    ),
                ],
              ),
            ),
            if (_suggestions.isNotEmpty)
              SizedBox(
                height: 44,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: gutter),
                  itemCount: _suggestions.length,
                  separatorBuilder: (_, _) => const SizedBox(width: 8),
                  itemBuilder: (context, i) => _SuggestionChip(
                    label: _suggestions[i],
                    onTap: () => _send(_suggestions[i]),
                  ),
                ),
              ),
            Padding(
              padding: const EdgeInsets.fromLTRB(gutter, 10, gutter, 16),
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _input,
                      minLines: 1,
                      maxLines: 3,
                      keyboardType: TextInputType.text,
                      textInputAction: TextInputAction.send,
                      textCapitalization: TextCapitalization.sentences,
                      onSubmitted: _send,
                      style: sans(16, color: palette.ink),
                      decoration: InputDecoration(
                        hintText: 'Sorunuzu yazın',
                        hintStyle: sans(16, color: palette.inkSoft),
                        filled: true,
                        fillColor: palette.surface,
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: 16,
                          vertical: 14,
                        ),
                        enabledBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(radiusM),
                          borderSide: BorderSide(color: palette.line),
                        ),
                        focusedBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(radiusM),
                          borderSide: BorderSide(
                            color: palette.accent,
                            width: 2,
                          ),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Semantics(
                    button: true,
                    label: 'Gönder',
                    child: Opacity(
                      opacity: _waiting ? 0.45 : 1,
                      child: Material(
                        color: palette.accent,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(radiusM),
                        ),
                        child: InkWell(
                          borderRadius: BorderRadius.circular(radiusM),
                          onTap: _waiting ? null : () => _send(_input.text),
                          child: SizedBox(
                            width: 52,
                            height: 52,
                            child: Icon(
                              PhosphorIconsRegular.paperPlaneRight,
                              size: 22,
                              color: palette.onAccent,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Bubble extends StatelessWidget {
  const _Bubble({required this.message, required this.onAction});

  final _Message message;
  final VoidCallback onAction;

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    final fromUser = message.fromUser;
    final action = message.action;
    final engineNote = switch (message.engine) {
      'rules' => 'Hazır yanıt',
      'claude' => 'Yapay zekâ yanıtı',
      _ => null,
    };

    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: fromUser
            ? CrossAxisAlignment.end
            : CrossAxisAlignment.start,
        children: [
          FractionallySizedBox(
            widthFactor: 0.86,
            alignment: fromUser ? Alignment.centerRight : Alignment.centerLeft,
            child: Align(
              alignment: fromUser
                  ? Alignment.centerRight
                  : Alignment.centerLeft,
              child: Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 14,
                  vertical: 10,
                ),
                decoration: BoxDecoration(
                  color: fromUser ? palette.accent : palette.surface,
                  border: fromUser ? null : Border.all(color: palette.line),
                  borderRadius: BorderRadius.circular(radiusL),
                ),
                child: Text(
                  message.text,
                  style: sans(
                    16,
                    color: fromUser ? palette.onAccent : palette.ink,
                  ),
                ),
              ),
            ),
          ),
          if (engineNote != null)
            Padding(
              padding: const EdgeInsets.only(top: 4, left: 2),
              child: Text(engineNote, style: sans(13, color: palette.inkSoft)),
            ),
          if (action != null && message.actionDone)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Row(
                children: [
                  Icon(
                    PhosphorIconsRegular.checkCircle,
                    size: 22,
                    color: palette.accent,
                  ),
                  const SizedBox(width: 8),
                  Text('Ayar güncellendi', style: sans(15, weight: 600)),
                ],
              ),
            )
          else if (action != null)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: AppButton(
                label: action.label,
                kind: AppButtonKind.quiet,
                busy: message.actionBusy,
                onPressed: onAction,
              ),
            ),
        ],
      ),
    );
  }
}

class _SuggestionChip extends StatelessWidget {
  const _SuggestionChip({required this.label, required this.onTap});

  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    final shape = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(radiusM),
      side: BorderSide(color: palette.line),
    );

    return Material(
      color: palette.surface,
      shape: shape,
      child: InkWell(
        customBorder: shape,
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14),
          child: Center(
            child: Text(label, style: sans(15, weight: 500, height: 1.2)),
          ),
        ),
      ),
    );
  }
}
