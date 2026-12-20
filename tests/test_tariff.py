import pytest

import tariff

NIGHT_HABIT = [22, 23, 0, 1, 2, 3, 4, 5, 6, 7]
EVENING_HABIT = list(range(14, 24))
SEASON_KWH = 75 * 10 * 169


def test_bands_follow_the_official_clock():
    assert [tariff.band_of(hour) for hour in (22, 5, 6, 16, 17, 21)] == ["Gece", "Gece", "Gündüz", "Gündüz", "Puant", "Puant"]
    assert sum(tariff.BAND_HOURS.values()) == 24


def test_night_habit_already_uses_the_cheapest_bands():
    assert tariff.habit_rate(NIGHT_HABIT) == pytest.approx(tariff.cheapest_bands_rate(10))


def test_evening_habit_costs_more_than_single_rate():
    assert tariff.habit_rate(EVENING_HABIT) > tariff.SINGLE_RATE > tariff.cheapest_bands_rate(10)


def test_season_comparison_for_the_default_pump():
    table = tariff.season_comparison(SEASON_KWH, 10, NIGHT_HABIT, "gece alışkanlığı", 144_099, 121_537, 6)
    energy = table["enerji_tl"]

    assert list(table.index) == [tariff.KEY_SINGLE, tariff.KEY_NIGHT_FIRST, tariff.KEY_MARKET, tariff.KEY_MARKET_POND]
    assert energy[tariff.KEY_SINGLE] == pytest.approx(295_814, abs=1)
    assert energy[tariff.KEY_NIGHT_FIRST] == pytest.approx(152_298, abs=1)
    assert energy[tariff.KEY_MARKET_POND] == pytest.approx(121_537, abs=1)
    assert (table["toplam_tl"] - table["enerji_tl"]).round(0).nunique() == 1


def test_evening_habit_keeps_its_own_row():
    table = tariff.season_comparison(SEASON_KWH, 10, EVENING_HABIT, "akşam alışkanlığı", 144_099, None, None)

    assert tariff.KEY_HABIT in table.index
    assert table.loc[tariff.KEY_HABIT, "enerji_tl"] > table.loc[tariff.KEY_SINGLE, "enerji_tl"]


@pytest.mark.parametrize("pump_hours", [2, 6, 8])
def test_short_pumping_fits_in_the_night_band_without_a_pond(pump_hours):
    habit = NIGHT_HABIT[:pump_hours]
    table = tariff.season_comparison(75 * pump_hours * 169, pump_hours, habit, "gece alışkanlığı", 50_000, None, None)

    assert list(table.index) == [tariff.KEY_SINGLE, tariff.KEY_NIGHT_FIRST, tariff.KEY_MARKET]
    assert table.loc[tariff.KEY_NIGHT_FIRST, "enerji_tl"] == pytest.approx(75 * pump_hours * 169 * tariff.BAND_RATES["Gece"])


def test_previous_season_night_first_cost():
    assert tariff.previous_season_night_first_tl(SEASON_KWH, 10) == pytest.approx(118_539, abs=1)
