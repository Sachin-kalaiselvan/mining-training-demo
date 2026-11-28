using System;
using System.Linq;
using Mining.Logic;
using Mining.UI;
using UnityEngine;

namespace Mining.Hub
{
    // start screen: stand on the ready line with the truck behind the board, pick a module
    public class HubModule : ModuleBase
    {
        public override Vector3 StartPosition => new Vector3(9.5f, 0, 0);
        public override float StartYaw => -90f;

        WorldPanel _panel;
        bool _confirmClear;

        static readonly (string id, string scene, string phase, string title, string blurb, int pass)[] Modules =
        {
            ("inspection", "Inspection", "Before the shift", "Pre-shift inspection", "Walk round a 90 t haul truck and find what's wrong with it. Faults change every attempt.", InspectionRules.PassMark),
            ("drill", "Drill", "Underground", "Gas alarm and escape", "Your gas monitor alarms at the face. Fit the self-rescuer and get to the refuge chamber.", DrillRules.PassMark),
        };

        public override void Build()
        {
            PitSite.Build(transform);
            var truck = new GameObject("Truck");
            truck.transform.SetParent(transform, false);
            truck.transform.localPosition = new Vector3(-6, 0, 3);
            truck.transform.localRotation = Quaternion.Euler(0, 30, 0);
            Inspection.TruckBuilder.Build(truck.transform, new System.Collections.Generic.HashSet<string>());

            var holder = new GameObject("Board");
            holder.transform.SetParent(transform, false);
            holder.transform.localPosition = new Vector3(8.4f, 1.45f, 0);
            holder.transform.localRotation = Quaternion.Euler(0, -90, 0);
            _panel = WorldPanel.Create("Panel", holder.transform, new Vector2(900, 900));
            ShowMenu();
        }

        void ShowMenu()
        {
            _confirmClear = false;
            var rec = MiningApp.I.Records;
            _panel.Clear();
            _panel.Title("<size=72>Shift-ready</size>");
            _panel.Text("Safety and equipment training for mine crews. Pick where you want to start.", 26, Pal.Ink2);
            _panel.Space(6);
            foreach (var m in Modules)
            {
                var best = rec.Best(m.id);
                string status = best == null ? "Not started" : $"Best {best.score}  {(best.passed ? "<color=#2e8b57>passed</color>" : "<color=#c8372d>not yet</color>")}";
                _panel.Kicker($"{m.phase}   <color=#4d555d>{status}</color>", Pal.Hex("#a67d00"));
                _panel.Button(m.title, Pal.Shaft, () => MiningApp.I.Load(m.scene), 84);
                _panel.Text(m.blurb, 22, Pal.Ink2);
            }
            _panel.Space(6);
            var row = _panel.Row();
            _panel.Button("Training records", Pal.Rock, ShowRecords, 66, row);
            _panel.Text("The conveyor twin and pump strip-down run in the browser version.", 18, Pal.Ink2);
            _panel.Show();
        }

        void ShowRecords()
        {
            var rec = MiningApp.I.Records;
            _panel.Clear();
            _panel.Title("Training records");
            _panel.Text($"{rec.attempts.Count} attempts on this headset", 22, Pal.Ink2);
            foreach (var m in Modules)
            {
                var best = rec.Best(m.id);
                _panel.Kicker($"{m.title}   {rec.Count(m.id)} attempts");
                _panel.Meter(best != null ? best.score / 100f : 0, best != null && best.passed ? Pal.Go : Pal.HiVis, 12);
            }
            _panel.Space(4);
            foreach (var a in rec.attempts.Take(6))
            {
                var when = DateTimeOffset.FromUnixTimeSeconds(a.at).ToLocalTime().ToString("d MMM HH:mm");
                var title = Modules.FirstOrDefault(x => x.id == a.module).title ?? a.module;
                var note = a.notes != null && a.notes.Count > 0 ? a.notes[0] : "Clean run";
                _panel.Text($"<b>{when}</b>  {title}  <b>{a.score}</b> {(a.passed ? "<color=#2e8b57>pass</color>" : "<color=#c8372d>not yet</color>")}\n<size=18><color=#4d555d>{note}</color></size>", 22);
            }
            if (rec.attempts.Count == 0) _panel.Text("No attempts yet. Records save when you finish a module.", 24, Pal.Ink2);
            var row = _panel.Row();
            _panel.Button("Back", Pal.Shaft, ShowMenu, 66, row);
            if (rec.attempts.Count > 0)
                _panel.Button(_confirmClear ? "Tap again to clear" : "Clear records", Pal.Stop, () =>
                {
                    if (_confirmClear) { MiningApp.I.ClearRecords(); ShowMenu(); }
                    else { _confirmClear = true; ShowRecords(); }
                }, 66, row);
            _panel.Show();
        }
    }
}
