import pytest

import results


def test_smart_irrigation_removes_stress_days_and_deep_percolation():
    means = results.water_scenario_means(results.load_water_balance())
    smart, calendar = means.loc[results.SCENARIO_SMART], means.loc[results.SCENARIO_CALENDAR]

    assert smart["stres_gun"] < 1 < calendar["stres_gun"]
    assert smart["derine_kayip_mm"] < 0.25 * calendar["derine_kayip_mm"]


def test_water_saving_only_appears_in_wet_seasons():
    pumped = results.pumped_by_year(results.load_water_balance())

    assert results.wet_year_saving_pct(pumped) == pytest.approx(9.5, abs=0.1)
    assert abs(results.dry_year_saving_pct(pumped)) < 2


def test_forecast_backtest_covers_the_holdout_season():
    forecast = results.load_yearly_forecast()

    assert forecast.index.max() == 2026
    assert forecast.loc[2026, "tasarruf_lgbm_dogrusal"] == pytest.approx(38.5, abs=0.1)
    assert (forecast["tasarruf_kahin"] >= forecast["tasarruf_lgbm_dogrusal"]).all()


def test_net_aquifer_draw_is_not_lower_with_smart_irrigation():
    net = results.net_aquifer_draw(results.load_water_balance())

    assert net[results.SCENARIO_SMART] > net[results.SCENARIO_CALENDAR]
