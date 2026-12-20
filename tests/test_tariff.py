import pytest

import tariff

NIGHT_HABIT = [22, 23, 0, 1, 2, 3, 4, 5, 6, 7]
EVENING_HABIT = list(range(14, 24))


def test_bands_follow_the_official_clock():
    assert [tariff.band_of(hour) for hour in (22, 5, 6, 16, 17, 21)] == ["Gece", "Gece", "Gündüz", "Gündüz", "Puant", "Puant"]
    assert sum(tariff.BAND_HOURS.values()) == 24


def test_night_habit_already_uses_the_cheapest_bands():
    assert tariff.habit_rate(NIGHT_HABIT) == pytest.approx(tariff.cheapest_bands_rate(10))


def test_evening_habit_costs_more_than_single_rate():
    assert tariff.habit_rate(EVENING_HABIT) > tariff.SINGLE_RATE > tariff.cheapest_bands_rate(10)


def test_season_comparison_for_the_default_pump():
    season_kwh = 75 * 10 * 169
    table = tariff.season_comparison(season_kwh, 10, NIGHT_HABIT, "gece alışkanlığı", 144_099, 121_537, 6)
    energy = table.set_index("senaryo")["enerji_tl"]

    assert len(table) == 5
    assert energy.iloc[0] == pytest.approx(295_814, abs=1)
    assert energy["Üç zamanlı · önce gece, puanttan kaçın"] == pytest.approx(152_298, abs=1)
    assert energy.filter(like="tamamı gece").iloc[0] == pytest.approx(113_425, abs=1)
    assert (table["toplam_tl"] - table["enerji_tl"]).round(0).nunique() == 1


def test_evening_habit_keeps_its_own_row():
    table = tariff.season_comparison(75 * 10 * 169, 10, EVENING_HABIT, "akşam alışkanlığı", 144_099, None, None)

    assert len(table) == 5
    assert table["senaryo"].str.contains("akşam alışkanlığı").any()
