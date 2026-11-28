using System;
using System.Collections.Generic;

namespace Mining.Logic
{
    public enum DrillOutcome { None, Safe, Collapsed, AirOut }

    public sealed class DrillResult
    {
        public int Score;
        public bool Passed;
        public List<string> Notes = new List<string>();
    }

    // gas monitor numbers + scoring for the escape drill. no unity in here so it can be unit tested
    public static class DrillRules
    {
        public const int PassMark = 70;
        public const float RescuerSeconds = 150f; // compressed, the real unit is ~30 min
        public const float CollapseDose = 100f;

        public static float Ch4(float t, float alarmAt, bool working) =>
            working ? 0.2f + t * 0.08f : Math.Min(2.1f, 0.2f + alarmAt * 0.08f + Math.Max(0, t - alarmAt) * 0.07f);

        public static float CoAmbient(float since, bool working) => working ? 4f : Math.Min(400f, 4f + since * 9f);

        // how much worse it is where you are standing. low by the chamber, worst past the barricade.
        // d = metres along the main drive measured from the junction (face end is ~42)
        public static float LocalFactor(float d, float x, float wrongLineX)
        {
            float k = Clamp01((d - 16f) / 26f) * 0.6f;
            if (x > wrongLineX) k += 0.9f;
            return k + 0.35f;
        }

        public static float O2(float since) => 20.9f - Math.Min(2f, since * 0.03f);

        public static DrillResult Score(DrillOutcome outcome, float? donSecs, float escapeSecs, bool doorShut, bool called, bool wrongWay)
        {
            var r = new DrillResult();
            if (donSecs.HasValue)
            {
                int p = (int)Math.Round(30 * Clamp01(1 - (donSecs.Value - 12) / 30f));
                r.Score += p;
                if (p < 30) r.Notes.Add($"Self-rescuer took {Math.Round(donSecs.Value)} s, aim for under 12 s");
            }
            else r.Notes.Add("Self-rescuer never fitted");

            if (outcome == DrillOutcome.Safe)
            {
                r.Score += 40;
                int bonus = (int)Math.Round(20 * Clamp01(1 - (escapeSecs - 60) / 90f));
                r.Score += bonus;
                if (bonus < 15) r.Notes.Add("Slow to the chamber, move with purpose");
                if (doorShut) r.Score += 5;
                if (called) r.Score += 5;
            }
            else r.Notes.Add(outcome == DrillOutcome.Collapsed ? "Overcome by CO before fitting the self-rescuer" : "Self-rescuer ran out before you reached the chamber");

            if (wrongWay)
            {
                r.Score = Math.Max(0, r.Score - 20);
                r.Notes.Add("Went past the barricade into bad ground");
            }
            r.Score = Math.Min(100, r.Score);
            r.Passed = outcome == DrillOutcome.Safe && r.Score >= PassMark;
            return r;
        }

        static float Clamp01(float v) => v < 0 ? 0 : v > 1 ? 1 : v;
    }
}
