"""Runs the dashboard headlessly in every tariff mode."""

from datetime import date
from pathlib import Path

import pytest
from streamlit.testing.v1 import AppTest

APP = str(Path(__file__).resolve().parents[1] / "app" / "app.py")


@pytest.fixture(scope="module")
def app() -> AppTest:
    return AppTest.from_file(APP, default_timeout=120).run()


def test_opens_on_a_season_day_without_errors(app):
    assert not app.exception
    assert app.sidebar.date_input[0].value == date(2026, 7, 7)
    assert len(app.tabs) == 6


def test_every_mode_produces_a_plan_and_a_message(app):
    for mode in app.sidebar.radio[0].options:
        app.sidebar.radio[0].set_value(mode).run()

        assert not app.exception, mode
        assert app.code[0].value.startswith("7 Temmuz Salı"), mode
        assert all(metric.value != "–" for metric in app.metric), mode

    app.sidebar.radio[0].set_value(app.sidebar.radio[0].options[0]).run()


def test_headline_cards_show_the_verified_numbers(app):
    cards = {metric.label: metric.value for metric in app.metric}

    assert cards["Bugünkü tasarruf"] == "874 TL"
    assert cards["Üç zamanlı tarife, önce gece"] == "152.298 TL"
    assert cards["Saatlik sözleşme, en ucuz saatler"] == "144.099 TL"
    assert cards["Saatlik sözleşme + havuz (6 saat)"] == "121.537 TL"
    assert cards["2026 sezon tasarrufu"] == "104.473 TL"


@pytest.mark.parametrize("pump_hours", [2, 6, 8, 14, 20])
def test_every_mode_survives_other_pumping_durations(pump_hours):
    app = AppTest.from_file(APP, default_timeout=120).run()
    app.sidebar.slider[0].set_value(pump_hours).run()

    for mode in app.sidebar.radio[0].options:
        app.sidebar.radio[0].set_value(mode).run()

        assert not app.exception, (pump_hours, mode)


def test_habits_buttons_and_distribution_toggle():
    app = AppTest.from_file(APP, default_timeout=120).run()

    for habit in app.sidebar.selectbox[0].options:
        app.sidebar.selectbox[0].set_value(habit).run()

        assert not app.exception, habit

    app.toggle[0].set_value(True).run()

    assert not app.exception

    for button in app.sidebar.button:
        button.click().run()

        assert not app.exception, button.label


def test_three_rate_mode_suggests_one_unbroken_night_block():
    app = AppTest.from_file(APP, default_timeout=120).run()
    app.sidebar.radio[0].set_value(app.sidebar.radio[0].options[1]).run()

    assert "22:00–08:00" in app.code[0].value or "00:00–08:00 · 22:00–00:00" in app.code[0].value
