using System.Collections.Generic;
using System.Linq;
using Mining.Logic;
using Xunit;

public class InspectionTests
{
    static Dictionary<string, Call> Perfect(ISet<string> faults) =>
        InspectionRules.Points.ToDictionary(p => p.Id, p => faults.Contains(p.Id) ? Call.Defect : Call.Ok);

    [Fact]
    public void perfect_run_scores_100()
    {
        var f = new HashSet<string> { "tyreCut", "coolantLow" };
        var r = InspectionRules.Score(f, Perfect(f), Decision.TagOut);
        Assert.Equal(100, r.Score);
        Assert.True(r.Passed);
    }

    [Fact]
    public void missing_a_critical_fails_even_with_a_high_score()
    {
        var f = new HashSet<string> { "missingNut" };
        var calls = Perfect(f);
        calls["missingNut"] = Call.Ok;
        var r = InspectionRules.Score(f, calls, Decision.TagOut);
        Assert.Equal(92, r.Score);
        Assert.True(r.MissedCritical);
        Assert.False(r.Passed);
    }

    [Fact]
    public void minor_only_truck_should_go_into_service()
    {
        var f = new HashSet<string> { "coolantLow", "handrail" };
        Assert.True(InspectionRules.Score(f, Perfect(f), Decision.Service).Passed);
        Assert.False(InspectionRules.Score(f, Perfect(f), Decision.TagOut).Passed);
    }

    [Fact]
    public void roll_gives_three_to_five_known_faults()
    {
        var rng = new System.Random(4);
        var ids = InspectionRules.Points.Select(p => p.Id).ToHashSet();
        for (int i = 0; i < 200; i++)
        {
            var f = InspectionRules.RollFaults(rng);
            Assert.InRange(f.Count, 3, 5);
            Assert.True(f.IsSubsetOf(ids));
        }
    }
}

public class DrillTests
{
    [Fact]
    public void fast_clean_escape_is_full_marks()
    {
        var r = DrillRules.Score(DrillOutcome.Safe, 8, 50, true, true, false);
        Assert.Equal(100, r.Score);
        Assert.True(r.Passed);
    }

    [Fact]
    public void wrong_way_costs_twenty()
    {
        var r = DrillRules.Score(DrillOutcome.Safe, 8, 50, true, true, true);
        Assert.Equal(80, r.Score);
    }

    [Fact]
    public void collapse_never_passes()
    {
        var r = DrillRules.Score(DrillOutcome.Collapsed, null, 30, false, false, false);
        Assert.False(r.Passed);
        Assert.Equal(0, r.Score);
    }

    [Fact]
    public void slow_fit_loses_points()
    {
        var r = DrillRules.Score(DrillOutcome.Safe, 27, 60, true, true, false);
        Assert.Equal(15 + 40 + 20 + 10, r.Score);
    }

    [Fact]
    public void gas_rises_after_alarm_and_caps()
    {
        Assert.True(DrillRules.Ch4(20, 6, false) > DrillRules.Ch4(10, 6, false));
        Assert.Equal(2.1f, DrillRules.Ch4(500, 6, false), 3);
        Assert.Equal(400f, DrillRules.CoAmbient(1000, false));
    }

    [Fact]
    public void barricade_side_is_worse()
    {
        Assert.True(DrillRules.LocalFactor(0, 10, 6) > DrillRules.LocalFactor(0, -10, 6));
    }
}

public class RecordsTests
{
    [Fact]
    public void best_and_cap()
    {
        var r = new Records();
        for (int i = 0; i < 250; i++) r.Add(new Attempt { module = "drill", score = i % 90 });
        Assert.Equal(200, r.attempts.Count);
        Assert.Equal(89, r.Best("drill").score);
        Assert.Null(r.Best("inspection"));
    }
}
