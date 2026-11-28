using System.Collections.Generic;
using System.Linq;
using Mining.Logic;
using Mining.UI;
using UnityEngine;

namespace Mining.Inspection
{
    public class InspectionModule : ModuleBase
    {
        enum Phase { Brief, Walk, Signoff, Result }

        // marker positions, same as the web build (x forward, y up, z truck right)
        static readonly Dictionary<string, Vector3> Spots = new Dictionary<string, Vector3>
        {
            { "isolator", P(4.7f, 1.35f, -2.95f) },
            { "tyreCut", P(3.7f, 2.37f, -2.95f) },
            { "headlight", P(5.05f, 1.75f, -1.45f) },
            { "handrail", P(5.0f, 4.0f, 0.6f) },
            { "extinguisher", P(4.55f, 3.8f, -2.65f) },
            { "coolantLow", P(4.66f, 3.1f, 1.4f) },
            { "mirror", P(5.27f, 4.05f, 3.2f) },
            { "missingNut", P(3.3f, 1.35f, 2.8f) },
            { "hoistLeak", P(0.4f, 1.9f, 1.7f) },
            { "rockInDuals", P(-1.5f, 1.0f, 3.3f) },
        };
        // which way each marker is pushed out so it isn't buried in the part
        static readonly Dictionary<string, Vector3> Out = new Dictionary<string, Vector3>
        {
            { "isolator", P(0.3f, 0, -0.4f) }, { "tyreCut", P(0.2f, 0, -0.5f) }, { "headlight", P(0.5f, 0, 0) }, { "handrail", P(0.4f, 0.1f, 0.1f) },
            { "extinguisher", P(0.3f, 0.1f, -0.3f) }, { "coolantLow", P(0.3f, 0, 0.3f) }, { "mirror", P(0.3f, 0.1f, 0.3f) }, { "missingNut", P(0.1f, 0, 0.5f) },
            { "hoistLeak", P(0.1f, -0.1f, 0.5f) }, { "rockInDuals", P(0.2f, 0, 0.5f) },
        };

        static Vector3 P(float x, float y, float z) => new Vector3(x, y, -z);

        public override Vector3 StartPosition => P(10.5f, 0, 2.5f);
        public override float StartYaw => -105f;

        HashSet<string> _faults;
        readonly Dictionary<string, Call> _calls = new Dictionary<string, Call>();
        readonly Dictionary<string, Marker> _markers = new Dictionary<string, Marker>();
        Decision _decision;
        Phase _phase;
        string _sel;
        float _t0, _secs;
        WorldPanel _panel;

        public override void Build()
        {
            _faults = InspectionRules.RollFaults(new System.Random());
            PitSite.Build(transform);
            TruckBuilder.Build(transform, _faults);

            foreach (var p in InspectionRules.Points)
            {
                var id = p.Id;
                var pos = Spots[id] + Out[id].normalized * 0.22f;
                var m = Marker.Create(transform, pos, () => Select(id));
                m.gameObject.SetActive(false);
                _markers[id] = m;
            }

            var board = new GameObject("Clipboard");
            board.transform.SetParent(transform, false);
            board.AddComponent<Clipboard>();
            _panel = WorldPanel.Create("Panel", board.transform, new Vector2(600, 920));
            ShowBrief();
        }

        public override void Begin() => _panel.GetComponentInParent<Clipboard>().Snap();

        void Update()
        {
            if (_phase == Phase.Walk || _phase == Phase.Signoff) _secs = Time.time - _t0;
        }

        // ------------------------------------------------------------ panels
        void ShowBrief()
        {
            _phase = Phase.Brief;
            _panel.Clear();
            _panel.Kicker("Start of day shift, ready line");
            _panel.Title("Walk round truck 214 before you take it");
            _panel.Text("Ten points to check. Some are fine, some aren't, and they change every attempt. Mark each one, then decide if the truck can go into service.");
            _panel.Text("<b>Critical items</b>  Tyres, wheel nuts, shutdown, extinguisher and mirrors. Miss a critical defect and the check fails whatever the score.", 24, Pal.Ink2);
            _panel.Text("Thumbstick to walk, point and pull the trigger on a marker to inspect it.", 22, Pal.Ink2);
            _panel.Space(6);
            _panel.Button("Start walk-round", Pal.HiVis, StartWalk);
            _panel.Button("Back to modules", Pal.Shaft, () => MiningApp.I.Load("Hub"), 60);
            _panel.Show();
        }

        void StartWalk()
        {
            _phase = Phase.Walk;
            _t0 = Time.time;
            foreach (var m in _markers.Values) m.gameObject.SetActive(true);
            RefreshMarkers();
            ShowWalk();
        }

        void ShowWalk()
        {
            _panel.Clear();
            int done = _calls.Count;
            _panel.Kicker($"{done} of 10 checked", Pal.Ink2);
            _panel.Meter(done / 10f, Pal.HiVis);
            var p = InspectionRules.Points.FirstOrDefault(x => x.Id == _sel);
            if (p != null)
            {
                _panel.Title(p.Title);
                _panel.Text(p.Check, 26);
                if (p.Critical) _panel.Kicker("Critical item", Pal.Stop);
                var row = _panel.Row();
                _panel.Button("Looks fine", Pal.Go, () => Mark(p.Id, Call.Ok), 84, row);
                _panel.Button("Report defect", Pal.Stop, () => Mark(p.Id, Call.Defect), 84, row);
                if (_calls.TryGetValue(p.Id, out var c)) _panel.Text(c == Call.Ok ? "You marked this fine." : "You reported a defect here.", 22, Pal.Ink2);
            }
            else
            {
                _panel.Title(done < 10 ? "Pick a marker on the truck" : "All ten checked");
                foreach (var pt in InspectionRules.Points)
                {
                    _calls.TryGetValue(pt.Id, out var c);
                    string tag = c == Call.Ok ? "<color=#2e8b57>fine</color>" : c == Call.Defect ? "<color=#c8372d>defect</color>" : pt.Critical ? "<color=#4d555d>critical, to check</color>" : "<color=#4d555d>to check</color>";
                    _panel.Text($"{pt.Title}  <size=20>{tag}</size>", 24);
                }
            }
            if (done == 10) _panel.Button("Go to sign-off", Pal.Shaft, ShowSignoff, 70);
            _panel.Pulse();
        }

        void Select(string id)
        {
            if (_phase != Phase.Walk) return;
            _sel = id;
            RefreshMarkers();
            ShowWalk();
        }

        void Mark(string id, Call c)
        {
            _calls[id] = c;
            _sel = null;
            RefreshMarkers();
            ShowWalk();
        }

        void RefreshMarkers()
        {
            foreach (var kv in _markers)
            {
                _calls.TryGetValue(kv.Key, out var c);
                var col = c == Call.Ok ? Pal.Go : c == Call.Defect ? Pal.Stop : Pal.HiVis;
                kv.Value.SetState(c != Call.None, col, kv.Key == _sel);
            }
        }

        void ShowSignoff()
        {
            _phase = Phase.Signoff;
            _sel = null;
            RefreshMarkers();
            _panel.Clear();
            _panel.Kicker("Sign-off");
            _panel.Title("Can truck 214 go into service?");
            int defects = _calls.Values.Count(c => c == Call.Defect);
            _panel.Text($"You reported {defects} defects. Any critical defect means the truck is tagged out and stays on the ready line.");
            _panel.Button("Fit for service", Pal.Go, () => Finish(Decision.Service), 84);
            _panel.Button("Tag out, not fit", Pal.Stop, () => Finish(Decision.TagOut), 84);
            _panel.Button("Back to the checklist", Pal.Rock, () => { _phase = Phase.Walk; ShowWalk(); }, 60);
            _panel.Show();
        }

        void Finish(Decision d)
        {
            _decision = d;
            _phase = Phase.Result;
            foreach (var m in _markers.Values) m.gameObject.SetActive(false);
            var r = InspectionRules.Score(_faults, _calls, _decision);
            MiningApp.I.Save(new Attempt { module = "inspection", score = r.Score, passed = r.Passed, seconds = Mathf.RoundToInt(_secs), notes = r.Notes });

            _panel.Clear();
            _panel.Kicker($"Result, {Mathf.FloorToInt(_secs / 60)} min {Mathf.FloorToInt(_secs % 60)} s");
            _panel.Title($"{r.Score}  {(r.Passed ? "<color=#2e8b57>Pass</color>" : "<color=#c8372d>Not yet</color>")}");
            var fill = _panel.Meter(0, r.Passed ? Pal.Go : Pal.Stop, 16);
            StartCoroutine(Grow(fill, r.Score / 100f));
            _panel.Text(r.Passed ? "Good walk-round. The truck is in the state you said it was." : r.MissedCritical ? "A critical defect got past you. On site that truck would have been released." : "Close. Look at what you missed and run it again with new faults.", 24);
            foreach (var p in InspectionRules.Points)
            {
                var truth = _faults.Contains(p.Id) ? Call.Defect : Call.Ok;
                _calls.TryGetValue(p.Id, out var c);
                bool right = c == truth;
                _panel.Text($"{(right ? "<color=#2e8b57>Right</color>" : "<color=#c8372d>Wrong</color>")} <b>{p.Title}</b>  <size=18>{(truth == Call.Defect ? p.Defect : "No defect.")}</size>", 20);
            }
            var row = _panel.Row();
            _panel.Button("All modules", Pal.Shaft, () => MiningApp.I.Load("Hub"), 70, row);
            _panel.Button("New truck", Pal.HiVis, () => MiningApp.I.Load("Inspection"), 70, row);
            _panel.Show();
        }

        System.Collections.IEnumerator Grow(UnityEngine.UI.Image fill, float to)
        {
            float t = 0;
            while (t < 1.1f)
            {
                t += Time.deltaTime;
                WorldPanel.SetMeter(fill, to * (1 - Mathf.Pow(1 - Mathf.Clamp01(t / 1.1f), 3)));
                yield return null;
            }
        }
    }
}
