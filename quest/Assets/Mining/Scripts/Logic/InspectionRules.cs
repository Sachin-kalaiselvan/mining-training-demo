using System;
using System.Collections.Generic;
using System.Linq;

namespace Mining.Logic
{
    public enum Call { None, Ok, Defect }
    public enum Decision { None, Service, TagOut }

    public sealed class CheckPoint
    {
        public string Id, Title, Check, Defect;
        public bool Critical;
    }

    public sealed class InspectionResult
    {
        public int Score;
        public bool Passed, MissedCritical, RightDecision;
        public List<string> Notes = new List<string>();
    }

    // same rules as the web version so a trainee scores the same on both
    public static class InspectionRules
    {
        public const int PassMark = 80;

        public static readonly CheckPoint[] Points =
        {
            new CheckPoint { Id = "isolator", Title = "Ground-level shutdown", Check = "E-stop guard in place, isolator switch undamaged.", Defect = "E-stop guard broken off. Someone can knock the stop or fail to reach it fast.", Critical = true },
            new CheckPoint { Id = "tyreCut", Title = "Front left tyre", Check = "Sidewall free of cuts, bulges and exposed cord.", Defect = "Sidewall cut. A 90 t truck tyre can fail explosively. Tag out and call the tyre bay.", Critical = true },
            new CheckPoint { Id = "headlight", Title = "Headlights", Check = "All four lamps working, lenses intact.", Defect = "Inner left lamp lens cracked and dead. Lighting is go/no-go on night shift.", Critical = false },
            new CheckPoint { Id = "handrail", Title = "Deck handrails", Check = "Rails straight, every section secure.", Defect = "A handrail section is bent outward. Fall from height risk on the walkway.", Critical = false },
            new CheckPoint { Id = "extinguisher", Title = "Fire extinguisher", Check = "Pin and tag fitted, gauge needle in the green.", Defect = "Safety pin missing and the gauge reads empty. Truck can't run without a charged extinguisher.", Critical = true },
            new CheckPoint { Id = "coolantLow", Title = "Coolant level", Check = "Level visible in the sight glass above the min mark.", Defect = "Coolant below the minimum mark. Report it and top up before start.", Critical = false },
            new CheckPoint { Id = "mirror", Title = "Right side mirror", Check = "Mirror glass present and adjusted.", Defect = "Mirror glass missing. The right side is the operator's biggest blind spot.", Critical = true },
            new CheckPoint { Id = "missingNut", Title = "Front right wheel nuts", Check = "Every wheel nut present, no rust trails.", Defect = "Two wheel nuts missing with a rust trail. Wheel could come off. Tag out.", Critical = true },
            new CheckPoint { Id = "hoistLeak", Title = "Hoist cylinder", Check = "Cylinder barrel dry, no oil on the ground under it.", Defect = "Hydraulic oil weeping from the right hoist cylinder and a puddle under it.", Critical = false },
            new CheckPoint { Id = "rockInDuals", Title = "Rear duals", Check = "Nothing caught between the rear twin tyres.", Defect = "Rock jammed between the duals. It can cut the tyres or get thrown at speed.", Critical = false },
        };

        public static HashSet<string> RollFaults(Random rng)
        {
            int n = 3 + rng.Next(3);
            return new HashSet<string>(Points.Select(p => p.Id).OrderBy(_ => rng.Next()).Take(n));
        }

        public static bool AnyCritical(ISet<string> faults) => Points.Any(p => p.Critical && faults.Contains(p.Id));

        public static InspectionResult Score(ISet<string> faults, IDictionary<string, Call> calls, Decision decision)
        {
            var r = new InspectionResult();
            foreach (var p in Points)
            {
                var truth = faults.Contains(p.Id) ? Call.Defect : Call.Ok;
                calls.TryGetValue(p.Id, out var c);
                if (c == truth) r.Score += 8;
                else
                {
                    if (truth == Call.Defect && p.Critical) r.MissedCritical = true;
                    r.Notes.Add(truth == Call.Defect ? $"Missed: {p.Title}" : $"False defect: {p.Title}");
                }
            }
            bool crit = AnyCritical(faults);
            r.RightDecision = decision == (crit ? Decision.TagOut : Decision.Service);
            if (r.RightDecision) r.Score += 20;
            else r.Notes.Add(crit ? "Released a truck with a critical defect" : "Tagged out a truck that was fit to run");
            r.Passed = r.Score >= PassMark && !r.MissedCritical && r.RightDecision;
            return r;
        }
    }
}
