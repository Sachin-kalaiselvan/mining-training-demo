using System.Collections;
using Mining.Logic;
using Mining.UI;
using TMPro;
using UnityEngine;
using UnityEngine.UI;
using UnityEngine.XR.Interaction.Toolkit.Interactables;

namespace Mining.Drill
{
    public class DrillModule : ModuleBase
    {
        enum Phase { Brief, Working, Alarm, Escape, Chamber, Result }

        public override Vector3 StartPosition => new Vector3(0, 0, -3);
        public override float StartYaw => 0f;

        Phase _phase;
        TunnelBuilder.Built _world;
        WorldPanel _panel;
        Light _lamp;
        float _t, _alarmAt, _dose, _air = DrillRules.RescuerSeconds, _smoke;
        float? _donnedAt;
        bool _wrongWay, _doorShut, _called;
        DrillOutcome _outcome;

        // wrist monitor bits
        TextMeshProUGUI _ch4, _co, _o2, _status;
        Image _alarmDot, _monBar;
        AudioSource _beep;
        SelfRescuer _rescuer;
        Marker _doorMarker, _phoneMarker;
        Image _airFill;
        TextMeshProUGUI _airText, _distText, _hint;

        public override void Build()
        {
            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.ExponentialSquared;
            RenderSettings.fogColor = new Color(0.11f, 0.105f, 0.1f);
            RenderSettings.fogDensity = 0.015f;
            RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Flat;
            RenderSettings.ambientLight = Pal.Hex("#2a3036");
            RenderSettings.skybox = null;
            RenderSettings.sun = null;
            var cam = MiningApp.I.Head.GetComponent<Camera>();
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = RenderSettings.fogColor;

            _world = TunnelBuilder.Build(transform);

            // cap lamp on the helmet. parented to the camera so it points where you look
            var lampGo = new GameObject("Cap lamp");
            lampGo.transform.SetParent(MiningApp.I.Head, false);
            lampGo.transform.localPosition = new Vector3(0, 0.1f, 0.05f);
            _lamp = lampGo.AddComponent<Light>();
            _lamp.type = LightType.Spot; _lamp.spotAngle = 52; _lamp.innerSpotAngle = 22; _lamp.range = 24; _lamp.intensity = 4.5f; _lamp.color = Pal.Hex("#fff4e0");
            _lamp.shadows = LightShadows.Soft;
            // the lamp lives on the rig, not in this scene, so clean it up when the scene goes
            gameObject.AddComponent<DestroyWith>().Target = lampGo;

            BuildWrist();
            _rescuer = SelfRescuer.Create(transform, OnDonned);
            _rescuer.gameObject.SetActive(false);

            _doorMarker = Marker.Create(transform, _world.DoorButton.position, () => { if (_phase == Phase.Chamber) { _doorShut = true; ShowChamber(); } });
            _phoneMarker = Marker.Create(transform, _world.PhoneButton.position, () => { if (_phase == Phase.Chamber && _doorShut) { _called = true; ShowChamber(); } });
            _doorMarker.gameObject.SetActive(false); _phoneMarker.gameObject.SetActive(false);

            var board = new GameObject("Clipboard");
            board.transform.SetParent(transform, false);
            board.AddComponent<Clipboard>();
            _panel = WorldPanel.Create("Panel", board.transform, new Vector2(560, 640));
            ShowBrief();
        }

        public override void Begin() => _panel.GetComponentInParent<Clipboard>().Snap();

        void BuildWrist()
        {
            var hand = MiningApp.I.LeftHand ? MiningApp.I.LeftHand : MiningApp.I.Head;
            var mon = WorldPanel.Create("Gas monitor", hand, new Vector2(150, 120), dark: true);
            mon.transform.localPosition = new Vector3(0.0f, 0.035f, -0.06f);
            mon.transform.localRotation = Quaternion.Euler(55, 0, 0);
            gameObject.AddComponent<DestroyWith>().Target = mon.gameObject;
            var head = mon.Row(4);
            var label = mon.Text("Gas monitor", 11, Pal.Concrete, FontStyles.Bold, head);
            _alarmDot = WorldPanel.NewRect("dot", head).gameObject.AddComponent<Image>();
            _alarmDot.sprite = Sprite.Create(Tex.Circle(), new Rect(0, 0, 128, 128), Vector2.one * 0.5f);
            _alarmDot.color = Pal.Go;
            var le = _alarmDot.gameObject.AddComponent<LayoutElement>(); le.preferredWidth = 12; le.preferredHeight = 12; le.flexibleWidth = 0;
            _ch4 = mon.Text("CH4  0.20 %", 16, Pal.Hex("#d6f0c8"), FontStyles.Bold);
            _co = mon.Text("CO   4 ppm", 16, Pal.Hex("#d6f0c8"), FontStyles.Bold);
            _o2 = mon.Text("O2   20.9 %", 16, Pal.Hex("#d6f0c8"), FontStyles.Bold);
            _status = mon.Text("", 10, Pal.Concrete);
            mon.Content.GetComponent<VerticalLayoutGroup>().spacing = 2;
            mon.Content.offsetMin = new Vector2(10, 8); mon.Content.offsetMax = new Vector2(-10, -12);

            _beep = mon.gameObject.AddComponent<AudioSource>();
            _beep.clip = Beep();
            _beep.spatialBlend = 1; _beep.minDistance = 0.3f; _beep.volume = 0.6f;
        }

        static AudioClip Beep()
        {
            const int rate = 44100; int n = rate / 6;
            var d = new float[n];
            for (int i = 0; i < n; i++) d[i] = Mathf.Sin(i * 2 * Mathf.PI * 2900f / rate) * 0.5f * Mathf.Min(1, (n - i) / 400f) * Mathf.Min(1, i / 200f);
            var c = AudioClip.Create("beep", n, 1, rate, false);
            c.SetData(d, 0);
            return c;
        }

        // ------------------------------------------------------------ flow
        void ShowBrief()
        {
            _phase = Phase.Brief;
            _panel.Clear();
            _panel.Kicker("Level 4, main drive, near the face");
            _panel.Title("Know what to do when the alarm goes");
            _panel.Text("At some point your gas monitor (left wrist) will alarm and the power will trip. Smoke will start coming down the drive.");
            _panel.Text("1  Fit your self-rescuer straight away. Grab it off your belt (grip) and bring it to your mouth.\n2  Follow the green reflectors and escape signs.\n3  Get into the refuge chamber, seal the door, call control.", 24, Pal.Ink2);
            _panel.Button("Start the shift", Pal.HiVis, StartShift);
            _panel.Button("Back to modules", Pal.Shaft, () => MiningApp.I.Load("Hub"), 60);
            _panel.Show();
        }

        void StartShift()
        {
            _phase = Phase.Working;
            _t = 0; _alarmAt = 6 + Random.value * 4; _dose = 0; _air = DrillRules.RescuerSeconds; _donnedAt = null; _wrongWay = false;
            _rescuer.gameObject.SetActive(true);
            _panel.Clear();
            _panel.Kicker("Normal shift");
            _panel.Title("Have a look around the face");
            _panel.Text("Get used to moving. Lights, vent duct and roof bolts are where you'd expect them.");
            _panel.Show();
        }

        void Update()
        {
            if (_phase == Phase.Brief || _phase == Phase.Result) return;
            float dt = Time.deltaTime;
            _t += dt;
            var head = MiningApp.I.Head.position;
            bool working = _phase == Phase.Working;
            float since = Mathf.Max(0, _t - _alarmAt);
            float d = Mathf.Clamp(TunnelBuilder.JunctionZ - head.z, 0, 42);
            if (head.z > TunnelBuilder.JunctionZ - 3) d = 0;
            float local = DrillRules.LocalFactor(d, head.x, TunnelBuilder.WrongLineX);
            float ch4 = DrillRules.Ch4(_t, _alarmAt, working);
            float co = DrillRules.CoAmbient(since, working) * local;
            float o2 = DrillRules.O2(working ? 0 : since);
            _smoke = working ? 0 : Mathf.Clamp01(since / 40f) * Mathf.Min(1, local);
            if (!_donnedAt.HasValue && !working) _dose += co / 220f * dt * 4f;
            if (_donnedAt.HasValue) _air = Mathf.Max(0, DrillRules.RescuerSeconds - (_t - _donnedAt.Value));
            if (head.x > TunnelBuilder.WrongLineX) _wrongWay = true;
            float dist = Vector3.Distance(new Vector3(head.x, 0, head.z), TunnelBuilder.ChamberDoor);

            RenderSettings.fogDensity = Mathf.Lerp(RenderSettings.fogDensity, 0.015f + _smoke * 0.16f, 1 - Mathf.Exp(-2 * dt));
            float c = 0.11f + _smoke * 0.08f;
            RenderSettings.fogColor = new Color(c, c * 0.95f, c * 0.9f);
            MiningApp.I.Head.GetComponent<Camera>().backgroundColor = RenderSettings.fogColor;
            var fader = MiningApp.I.GetComponent<ScreenFader>();
            if (fader) fader.SetHold(Mathf.Min(0.85f, _dose / DrillRules.CollapseDose * 0.9f), new Color(0.05f, 0.04f, 0.03f));

            bool alarm = _phase == Phase.Alarm || _phase == Phase.Escape || (_phase == Phase.Chamber && !_doorShut);
            _ch4.text = $"CH4  {ch4:0.00} %"; _co.text = $"CO   {Mathf.RoundToInt(co)} ppm"; _o2.text = $"O2   {o2:0.0} %";
            _ch4.color = ch4 >= 1 ? Pal.Hex("#ff8a80") : Pal.Hex("#d6f0c8");
            _co.color = co >= 30 ? Pal.Hex("#ff8a80") : Pal.Hex("#d6f0c8");
            _o2.color = o2 < 19.5f ? Pal.Hex("#ff8a80") : Pal.Hex("#d6f0c8");
            bool blink = alarm && Mathf.Repeat(Time.time, 0.5f) < 0.25f;
            _alarmDot.color = alarm ? (blink ? Pal.Stop : new Color(0.3f, 0.1f, 0.1f)) : Pal.Go;
            _status.text = _donnedAt.HasValue ? $"Air {Mathf.FloorToInt(_air / 60)}:{Mathf.FloorToInt(_air % 60):00}   chamber {Mathf.RoundToInt(dist)} m" : alarm ? "ALARM" : "";
            if (alarm && !_beep.isPlaying && Mathf.Repeat(Time.time, 0.5f) < 0.05f) _beep.Play();

            if (_airFill) { WorldPanel.SetMeter(_airFill, _air / DrillRules.RescuerSeconds); _airFill.color = _air < 40 ? Pal.Stop : Pal.Go; }
            if (_airText) _airText.text = $"Air left {Mathf.FloorToInt(_air / 60)}:{Mathf.FloorToInt(_air % 60):00}      To chamber {Mathf.RoundToInt(dist)} m";
            if (_hint) _hint.text = d > 30 ? "Head down the drive, away from the smoke." : head.z > TunnelBuilder.JunctionZ - 4 && head.x > -4 ? "At the junction. Which way do the signs point?" : "Keep following the green reflectors.";

            if (working && _t >= _alarmAt) TripPower();
            if (_dose >= DrillRules.CollapseDose) End(DrillOutcome.Collapsed);
            else if (_donnedAt.HasValue && _air <= 0 && _phase != Phase.Chamber) End(DrillOutcome.AirOut);
            else if (_phase == Phase.Escape && dist < 3.2f) EnterChamber();
        }

        void TripPower()
        {
            _phase = Phase.Alarm;
            foreach (var l in _world.DriveLights) l.enabled = false;
            foreach (var r in _world.DriveLamps) Mats.SetEmission(r.sharedMaterial, Color.black);
            _panel.Clear();
            _panel.Kicker("Gas alarm, power tripped", Pal.Stop);
            _panel.Title("Fit your self-rescuer now");
            _panel.Text("CO is climbing. You're breathing it until the mouthpiece is in. Grab the canister on your belt and bring it to your mouth.");
            _panel.Button("Fit self-rescuer", Pal.Stop, OnDonned, 84);
            _panel.Show();
            StartCoroutine(FlashPanel());
        }

        IEnumerator FlashPanel()
        {
            while (_phase == Phase.Alarm) { _panel.Pulse(); yield return new WaitForSeconds(1.2f); }
        }

        void OnDonned()
        {
            if (_donnedAt.HasValue || _phase != Phase.Alarm) return;
            _donnedAt = _t;
            _rescuer.gameObject.SetActive(false);
            _phase = Phase.Escape;
            _panel.Clear();
            _panel.Kicker("Self-rescuer on", Pal.Go);
            _panel.Title("Get to the refuge chamber");
            _hint = _panel.Text("", 26);
            _airText = _panel.Text("", 24, Pal.Ink2, FontStyles.Bold);
            _airFill = _panel.Meter(1, Pal.Go, 16);
            _panel.Show();
        }

        void EnterChamber()
        {
            _phase = Phase.Chamber;
            _doorMarker.gameObject.SetActive(true);
            ShowChamber();
        }

        void ShowChamber()
        {
            _doorMarker.SetState(_doorShut, _doorShut ? Pal.Go : Pal.HiVis, !_doorShut);
            _phoneMarker.gameObject.SetActive(_doorShut);
            _phoneMarker.SetState(_called, _called ? Pal.Go : Pal.HiVis, _doorShut && !_called);
            _panel.Clear();
            _panel.Kicker("At the refuge chamber", Pal.Go);
            _panel.Title("Seal up and report in");
            _panel.Text("Inside, the chamber has its own air. Shut the door to keep smoke out, then tell control who you are and where. Use the markers on the door and the phone, or the buttons here.");
            var b1 = _panel.Button(_doorShut ? "Door sealed" : "Shut and seal the door", Pal.Shaft, () => { _doorShut = true; ShowChamber(); }, 76);
            b1.interactable = !_doorShut;
            var b2 = _panel.Button(_called ? "Control has your name" : "Call control", Pal.Shaft, () => { _called = true; ShowChamber(); }, 76);
            b2.interactable = _doorShut && !_called;
            _panel.Pulse();
            if (_doorShut)
                foreach (var s in _world.Strobes) s.On = false;
            if (_doorShut && _called) End(DrillOutcome.Safe);
        }

        void End(DrillOutcome o)
        {
            if (_phase == Phase.Result) return;
            _outcome = o;
            _phase = Phase.Result;
            _doorMarker.gameObject.SetActive(false); _phoneMarker.gameObject.SetActive(false);
            _rescuer.gameObject.SetActive(false);
            var fader = MiningApp.I.GetComponent<ScreenFader>();
            if (fader) fader.SetHold(0, Color.black);
            float? don = _donnedAt.HasValue ? _donnedAt.Value - _alarmAt : (float?)null;
            float total = _t - _alarmAt;
            var r = DrillRules.Score(o, don, total, _doorShut, _called, _wrongWay);
            MiningApp.I.Save(new Attempt { module = "drill", score = r.Score, passed = r.Passed, seconds = Mathf.RoundToInt(total), notes = r.Notes });

            _panel.Clear();
            _panel.Kicker(o == DrillOutcome.Safe ? "You made it" : "You didn't make it out", o == DrillOutcome.Safe ? Pal.Go : Pal.Stop);
            _panel.Title($"{r.Score}  {(r.Passed ? "<color=#2e8b57>Pass</color>" : "<color=#c8372d>Not yet</color>")}");
            _panel.Meter(r.Score / 100f, r.Passed ? Pal.Go : Pal.Stop, 16);
            _panel.Text($"Self-rescuer fitted in {(don.HasValue ? Mathf.RoundToInt(don.Value) + " s" : "never")}.   Alarm to chamber {(o == DrillOutcome.Safe ? $"{Mathf.FloorToInt(total / 60)}:{Mathf.FloorToInt(total % 60):00}" : "not reached")}.", 24, Pal.Ink2);
            if (r.Notes.Count == 0) _panel.Text("Clean escape. Fast fit, right route, chamber sealed and reported.");
            foreach (var n in r.Notes) _panel.Text("<color=#c8372d>!</color>  " + n, 24);
            var row = _panel.Row();
            _panel.Button("All modules", Pal.Shaft, () => MiningApp.I.Load("Hub"), 70, row);
            _panel.Button("Run it again", Pal.HiVis, () => MiningApp.I.Load("Drill"), 70, row);
            _panel.Show();
        }

        void OnDestroy()
        {
            var fader = MiningApp.I ? MiningApp.I.GetComponent<ScreenFader>() : null;
            if (fader) fader.SetHold(0, Color.black);
        }
    }

    // destroys an object that lives outside this scene (on the rig) when the scene unloads
    public class DestroyWith : MonoBehaviour
    {
        public GameObject Target;
        void OnDestroy() { if (Target) Destroy(Target); }
    }

    // the canister on your belt. grab it (grip) and bring it to your mouth to fit it
    public class SelfRescuer : MonoBehaviour
    {
        XRGrabInteractable _grab;
        System.Action _onDonned;
        float _yaw;

        public static SelfRescuer Create(Transform parent, System.Action onDonned)
        {
            var go = new GameObject("Self-rescuer");
            go.transform.SetParent(parent, false);
            var k = new Kit(go.transform);
            k.Cyl(Mats.Paint("rescuer", Pal.Hex("#c9ccc8"), 0.4f, 44), Vector3.zero, Vector3.up, 0.055f, 0.2f, 20);
            k.Cyl(Mats.Lit("rescuerBand", Pal.Hex("#f2b705"), null, 0, 0.4f), Vector3.up * 0.06f, Vector3.up, 0.057f, 0.03f, 20);
            k.Cyl(Mats.Lit("rescuerCap", Pal.Hex("#1b1f23"), null, 0, 0.3f), Vector3.up * 0.105f, Vector3.up, 0.05f, 0.02f, 20);
            k.Build("Mesh", true, false);
            var rb = go.AddComponent<Rigidbody>(); rb.isKinematic = true; rb.useGravity = false;
            var col = go.AddComponent<CapsuleCollider>(); col.radius = 0.07f; col.height = 0.26f;
            var s = go.AddComponent<SelfRescuer>();
            s._onDonned = onDonned;
            s._grab = go.AddComponent<XRGrabInteractable>();
            s._grab.movementType = XRBaseInteractable.MovementType.Instantaneous;
            s._grab.throwOnDetach = false;
            s._grab.useDynamicAttach = true;

            var label = new GameObject("Hint").AddComponent<TextMeshPro>();
            label.transform.SetParent(go.transform, false);
            label.transform.localPosition = new Vector3(0, 0.18f, 0);
            if (Mats.Lib && Mats.Lib.font) label.font = Mats.Lib.font;
            label.text = "Self-rescuer\ngrip to grab"; label.fontSize = 0.35f; label.alignment = TextAlignmentOptions.Center; label.color = Pal.HiVis;
            label.rectTransform.sizeDelta = new Vector2(0.4f, 0.1f);
            go.AddComponent<FaceHead>();
            return s;
        }

        void LateUpdate()
        {
            var head = MiningApp.I.Head;
            if (_grab.isSelected)
            {
                if (Vector3.Distance(transform.position, head.position + head.up * -0.08f) < 0.2f) _onDonned?.Invoke();
                return;
            }
            // ride on the belt, front left of the hips
            float hy = head.eulerAngles.y;
            if (Mathf.Abs(Mathf.DeltaAngle(_yaw, hy)) > 50f) _yaw = Mathf.MoveTowardsAngle(_yaw, hy, 200f * Time.deltaTime);
            var target = new Vector3(head.position.x, head.position.y - 0.62f, head.position.z) + Quaternion.Euler(0, _yaw, 0) * new Vector3(-0.2f, 0, 0.18f);
            transform.position = Vector3.Lerp(transform.position, target, 1 - Mathf.Exp(-12 * Time.deltaTime));
            transform.rotation = Quaternion.Euler(0, _yaw, 0);
        }
    }

    public class FaceHead : MonoBehaviour
    {
        void LateUpdate()
        {
            var t = transform.Find("Hint");
            if (!t || !MiningApp.I) return;
            t.rotation = Quaternion.LookRotation(t.position - MiningApp.I.Head.position);
        }
    }
}
