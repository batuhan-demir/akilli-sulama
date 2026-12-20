from datetime import date

import farmer_message


def make_plan(**overrides) -> farmer_message.Plan:
    values = dict(day=date(2026, 7, 7), hours_text="06:00–08:00 · 09:00–17:00", pump_kw=75.0, pump_hours=10,
                  saving_tl=874.0, saving_pct=38.6, cheapest_hour=7, most_expensive_hour=21)
    values.update(overrides)

    return farmer_message.Plan(**values)


def test_template_states_day_hours_and_saving():
    message = farmer_message.template_message(make_plan())

    assert "7 Temmuz Salı" in message
    assert "06:00–08:00 · 09:00–17:00" in message
    assert "874 TL (%39)" in message
    assert "21:00" in message
    assert len(message) <= farmer_message.MAX_MESSAGE_CHARS


def test_template_skips_saving_when_unknown_or_zero():
    assert "tasarruf" not in farmer_message.template_message(make_plan(saving_tl=None, saving_pct=None))
    assert "tasarruf" not in farmer_message.template_message(make_plan(saving_tl=0.0, saving_pct=0.0))


def test_cooperative_message_names_the_pump_count():
    assert "20 pompanın sırası hazır" in farmer_message.template_message(make_plan(pump_count=20))


def test_facts_sent_to_the_model_never_invent_a_saving():
    assert "Tasarruf rakamı: yok" in farmer_message.plan_facts(make_plan(saving_tl=None, saving_pct=None))
