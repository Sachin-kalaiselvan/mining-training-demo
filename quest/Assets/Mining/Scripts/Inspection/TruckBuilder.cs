using System.Collections.Generic;
using UnityEngine;

namespace Mining.Inspection
{
    // 90 t rigid haul truck from primitives, same layout as the web build.
    // coordinates are written x forward, y up, z to the truck's right and go through P() so the
    // right side really ends up on the right in unity's left handed space
    public static class TruckBuilder
    {
        public const float TyreR = 1.35f, FrontX = 3.3f, RearX = -1.9f;
        static Vector3 P(float x, float y, float z) => new Vector3(x, y, -z);
        static readonly Vector3 AxleDir = Vector3.forward; // wheel axis, side to side

        public static GameObject Build(Transform parent, ISet<string> faults)
        {
            bool F(string id) => faults.Contains(id);
            var k = new Kit(parent);

            var yellow = Mats.Paint("truckYellow", Pal("#f5c518"), 0.5f, 2);
            var body = Mats.Paint("truckBody", Pal("#efbb16"), 0.75f, 5, 2);
            var dark = Mats.Paint("truckDark", Pal("#2b2d2f"), 0.6f, 8);
            var frame = Mats.Paint("truckFrame", Pal("#3a3a36"), 0.8f, 11, 2);
            var rubber = Mats.Lit("rubber", Color.white, Tex.Rubber(), 0, 0.15f, null, 1, new Vector2(2, 2));
            var rim = Mats.Paint("rim", Pal("#c9c4b8"), 0.8f, 13);
            var steel = Mats.Lit("steel", Color.white, Tex.Steel(), 0.9f, 0.55f);
            var chrome = Mats.Lit("chrome", Pal("#e8e8e8"), null, 1f, 0.9f);
            var glass = Mats.Clear("glass", new Color(0.16f, 0.23f, 0.25f, 0.55f));
            var lens = Mats.Glow("lens", Pal("#fffbe8"), Pal("#fff3cc"), 2.2f);
            var lensDead = Mats.Lit("lensDead", Pal("#5c5a52"), null, 0.2f, 0.6f);
            var red = Mats.Lit("red", Pal("#b3261e"), null, 0.1f, 0.55f);
            var amber = Mats.Glow("amber", Pal("#ff9a1f"), Pal("#ff7a00"), 1.5f);
            var hazard = Mats.Lit("hazard", Color.white, Tex.Hazard(), 0, 0.3f, null, 1, new Vector2(8, 1));
            var oil = Mats.Lit("oil", Pal("#120d06"), null, 0, 0.95f);
            var black = Mats.Lit("black", Pal("#111213"), null, 0, 0.2f);
            var coolant = Mats.Glow("coolant", Pal("#46c46a"), Pal("#1e6b33"), 0.4f);
            var sight = Mats.Clear("sight", new Color(1, 1, 1, 0.25f));
            var rock = Mats.Lit("rockLoose", Color.white, Tex.Rock(Pal("#6b6157")), 0, 0.1f, Tex.RockNormal(), 1.2f);
            var white = Mats.Flat("crackWhite", Pal("#e8e4d8"));
            var rust = Mats.Lit("rust", Pal("#7a3d16"), null, 0, 0.1f);
            var gauge = Mats.Flat("gaugeFace", Pal("#f3f1ea"));
            var needleOk = Mats.Flat("needleOk", Pal("#1f8a4c"));
            var needleBad = Mats.Flat("needleBad", Pal("#c8372d"));

            // frame rails + cross members
            k.Box(frame, P(0.2f, 1.7f, -0.75f), new Vector3(9.2f, 0.6f, 0.32f));
            k.Box(frame, P(0.2f, 1.7f, 0.75f), new Vector3(9.2f, 0.6f, 0.32f));
            foreach (var x in new[] { -3.6f, -1.9f, 0.2f, 2.2f, 3.9f }) k.Box(frame, P(x, 1.7f, 0), new Vector3(0.3f, 0.4f, 1.2f));
            k.Box(dark, P(RearX, TyreR, 0), new Vector3(0.9f, 0.9f, 3.0f));
            k.Cyl(dark, P(RearX, TyreR, 0), AxleDir, 0.55f, 1.2f);
            foreach (var s in new[] { -1f, 1f })
            {
                k.Tube(dark, P(FrontX, 1.5f, s * 1.55f), P(FrontX - 0.1f, 2.6f, s * 1.3f), 0.17f);
                k.Tube(chrome, P(FrontX, 1.9f, s * 1.55f), P(FrontX - 0.1f, 2.5f, s * 1.3f), 0.1f);
            }
            k.Cyl(dark, P(1.4f, 1.55f, -1.55f), Vector3.right, 0.45f, 2.2f);
            k.Box(yellow, P(1.4f, 1.6f, 1.5f), new Vector3(1.6f, 0.9f, 0.7f));

            // dump body: side plates, floor, tail, front wall, canopy
            var side = Shapes.Extrude(new[] { new Vector2(-5.75f, 3.45f), new Vector2(-5.0f, 2.4f), new Vector2(2.25f, 2.4f), new Vector2(2.45f, 5.05f), new Vector2(1.7f, 4.75f), new Vector2(-5.75f, 4.25f) }, 0.14f);
            foreach (var s in new[] { -1f, 1f })
            {
                k.Mesh(body, side, P(0, 0, s * 2.85f), Quaternion.identity, Vector3.one);
                foreach (var x in new[] { -4.4f, -2.8f, -1.2f, 0.4f, 1.8f }) k.Box(body, P(x, 3.4f, s * 2.97f), new Vector3(0.14f, 1.75f, 0.16f));
                k.Box(body, P(-1.8f, 4.45f, s * 2.96f), new Vector3(7.8f, 0.18f, 0.22f), Quaternion.Euler(0, 0, 3.9f));
                k.Box(body, P(-1.4f, 2.18f, s * 0.75f), new Vector3(7.2f, 0.3f, 0.3f));
            }
            k.Box(body, P(-1.37f, 2.42f, 0), new Vector3(7.3f, 0.16f, 5.7f));
            k.Box(body, P(-5.38f, 2.92f, 0), new Vector3(1.3f, 0.16f, 5.7f), Quaternion.Euler(0, 0, -54.4f));
            k.Box(body, P(2.35f, 3.75f, 0), new Vector3(0.18f, 2.75f, 5.7f), Quaternion.Euler(0, 0, -4f));
            k.Box(body, P(3.75f, 5.35f, 0), new Vector3(3.05f, 0.2f, 6.0f), Quaternion.Euler(0, 0, -3.4f));
            k.Box(body, P(5.25f, 5.2f, 0), new Vector3(0.2f, 0.42f, 6.0f));
            k.Cyl(steel, P(-4.4f, 2.05f, 0), AxleDir, 0.12f, 2.0f, 12);
            k.Cyl(amber, P(4.6f, 5.56f, -2.4f), Vector3.up, 0.11f, 0.22f, 16);

            // front end
            k.Box(yellow, P(4.75f, 1.3f, 0), new Vector3(0.45f, 0.6f, 5.6f));
            k.Box(hazard, P(4.99f, 1.32f, 0), new Vector3(0.05f, 0.25f, 5.5f));
            k.Box(yellow, P(3.65f, 2.3f, 0), new Vector3(2.3f, 1.5f, 2.3f));
            k.Box(dark, P(4.75f, 2.45f, 0), new Vector3(0.2f, 1.8f, 2.6f));
            for (int i = 0; i < 11; i++) k.Box(black, P(4.87f, 1.7f + i * 0.15f, 0), new Vector3(0.06f, 0.06f, 2.4f));
            float[] lampZ = { -1.9f, -1.45f, 1.45f, 1.9f };
            for (int i = 0; i < 4; i++)
            {
                bool cracked = F("headlight") && i == 1;
                k.Box(dark, P(5.0f, 1.75f, lampZ[i]), new Vector3(0.12f, 0.34f, 0.36f));
                k.Cyl(cracked ? lensDead : lens, P(5.065f, 1.75f, lampZ[i]), Vector3.right, 0.13f, 0.01f, 20);
                if (cracked)
                    for (int c = 0; c < 6; c++)
                    {
                        float a = c / 6f * 360f + Mathf.Sin(c * 7) * 23f;
                        var dir = Quaternion.AngleAxis(a, Vector3.right) * Vector3.up;
                        k.Box(white, P(5.075f, 1.75f, lampZ[i]) + dir * 0.05f, new Vector3(0.004f, 0.1f, 0.006f), Quaternion.LookRotation(Vector3.right, dir));
                    }
            }
            HeadLight(parent, P(5.1f, 1.8f, -1.6f), F("headlight") ? 1.5f : 3f);
            HeadLight(parent, P(5.1f, 1.8f, 1.6f), 3f);

            // coolant sight glass, right side of the radiator top tank
            var sg = P(4.62f, 3.05f, 1.33f);
            k.Box(dark, sg + P(0, 0, -0.02f), new Vector3(0.24f, 0.42f, 0.04f));
            k.Cyl(sight, sg + P(0, 0, 0.03f), Vector3.up, 0.045f, 0.34f, 12);
            bool low = F("coolantLow");
            k.Cyl(coolant, sg + P(0, low ? -0.14f : -0.04f, 0.03f), Vector3.up, 0.038f, low ? 0.05f : 0.25f, 12);
            k.Box(red, sg + P(0, -0.06f, 0.08f), new Vector3(0.12f, 0.012f, 0.01f));

            // ground level shutdown box, left bumper end
            var iso = P(4.7f, 1.15f, -2.82f);
            k.Box(dark, iso + P(0, 0, -0.03f), new Vector3(0.5f, 0.45f, 0.06f));
            k.Cyl(red, iso + P(-0.1f, 0.05f, -0.09f), P(0, 0, 1), 0.08f, 0.08f, 16);
            k.Cyl(red, iso + P(0.14f, 0.05f, -0.08f), P(0, 0, 1), 0.05f, 0.06f, 6);
            if (F("isolator"))
            {
                k.Box(yellow, iso + P(-0.18f, 0.0f, -0.1f), new Vector3(0.24f, 0.04f, 0.14f), Quaternion.Euler(10, 0, 105));
                k.Box(yellow, iso + P(0.05f, -0.22f, -0.12f), new Vector3(0.05f, 0.04f, 0.04f), Quaternion.Euler(30, 20, 45));
            }
            else k.Box(yellow, iso + P(-0.1f, 0.16f, -0.13f), new Vector3(0.24f, 0.04f, 0.14f));

            foreach (var s in new[] { -1f, 1f }) k.Cyl(dark, P(2.75f, 4.05f, s * 0.9f), Vector3.up, 0.11f, 1.1f, 14);

            // deck + cab
            k.Box(dark, P(3.75f, 3.0f, 0), new Vector3(2.3f, 0.1f, 5.8f));
            var cab = P(3.6f, 3.05f, -1.85f);
            k.Box(yellow, cab + P(0, 0.07f, 0), new Vector3(1.9f, 0.15f, 1.7f));
            foreach (var x in new[] { -0.9f, 0.9f }) foreach (var z in new[] { -0.8f, 0.8f }) k.Box(yellow, cab + P(x, 1.1f, z), new Vector3(0.1f, 1.9f, 0.1f));
            k.Box(yellow, cab + P(0, 2.08f, 0), new Vector3(1.95f, 0.15f, 1.75f));
            k.Box(glass, cab + P(0, 1.1f, 0), new Vector3(1.7f, 1.7f, 1.5f));
            k.Box(black, cab + P(-0.2f, 0.55f, 0), new Vector3(0.5f, 0.6f, 0.5f));

            // handrails along the front edge
            float railTop = 4.05f;
            float[] rz = { -2.5f, -1.2f, 0f, 1.2f };
            for (int i = 0; i < 4; i++)
            {
                float z = rz[i];
                bool bent = F("handrail") && i == 2;
                k.Tube(yellow, P(4.85f, 3.0f, z), P(4.85f, railTop, z), 0.025f, 8);
                if (bent) k.Tube(yellow, P(4.85f, railTop, z), P(5.35f, 3.55f, z + 0.95f), 0.025f, 8);
                else k.Tube(yellow, P(4.85f, railTop, z), P(4.85f, railTop, z + 1.25f), 0.025f, 8);
                k.Tube(yellow, P(4.85f, 3.55f, z), P(4.85f, 3.55f, z + 1.25f), 0.02f, 8);
            }
            k.Tube(yellow, P(4.85f, 3.0f, 2.45f), P(4.85f, railTop, 2.45f), 0.025f, 8);

            // access ladder, left front
            foreach (var z in new[] { -2.6f, -3.15f }) k.Tube(yellow, P(5.15f, 0.35f, z), P(4.55f, 3.0f, z), 0.03f, 8);
            for (int i = 0; i < 7; i++)
            {
                float t = (i + 0.5f) / 7f;
                k.Box(dark, P(5.15f - 0.6f * t, 0.35f + 2.65f * t, -2.875f), new Vector3(0.22f, 0.03f, 0.55f));
            }
            k.Tube(yellow, P(5.25f, 1.2f, -3.2f), P(4.7f, 4.0f, -3.2f), 0.022f, 8);

            // fire extinguisher at the top of the ladder
            var ex = P(4.5f, 3.05f, -2.65f);
            bool exBad = F("extinguisher");
            k.Cyl(red, ex + P(0, 0.32f, 0), Vector3.up, 0.09f, 0.58f, 18);
            k.Sphere(red, ex + P(0, 0.61f, 0), new Vector3(0.09f, 0.06f, 0.09f));
            k.Box(black, ex + P(0, 0.72f, 0), new Vector3(0.05f, 0.08f, 0.05f));
            k.Box(black, ex + P(0.07f, 0.78f, 0), new Vector3(0.2f, 0.025f, 0.04f));
            k.Cyl(chrome, ex + P(0.095f, 0.7f, 0.0f), Vector3.right, 0.032f, 0.01f, 16);
            k.Cyl(gauge, ex + P(0.101f, 0.7f, 0.0f), Vector3.right, 0.027f, 0.004f, 16);
            var needleDir = Quaternion.AngleAxis(exBad ? 138f : 6f, Vector3.right) * Vector3.up;
            k.Box(exBad ? needleBad : needleOk, ex + P(0.104f, 0.7f, 0) + needleDir * 0.012f, new Vector3(0.003f, 0.024f, 0.004f), Quaternion.LookRotation(Vector3.right, needleDir));
            if (!exBad)
            {
                k.Box(chrome, ex + P(0.02f, 0.76f, 0.06f), new Vector3(0.008f, 0.008f, 0.06f));
                k.Box(yellow, ex + P(0.04f, 0.71f, 0.1f), new Vector3(0.05f, 0.07f, 0.004f));
            }
            k.Box(dark, ex + P(-0.11f, 0.35f, 0), new Vector3(0.05f, 0.3f, 0.22f));

            // right side mirror
            var mir = P(4.85f, 3.9f, 2.95f);
            k.Tube(dark, mir + P(0, -0.6f, -0.1f), mir + P(0.4f, 0, 0.25f), 0.025f, 8);
            var head = mir + P(0.42f, 0.15f, 0.25f);
            var mrot = Quaternion.AngleAxis(-28f, Vector3.up);
            k.Box(dark, head, new Vector3(0.06f, 0.5f, 0.36f), mrot);
            if (!F("mirror")) k.Box(chrome, head + mrot * new Vector3(-0.032f, 0, 0), new Vector3(0.004f, 0.46f, 0.32f), mrot);

            // hoist cylinders
            foreach (var s in new[] { 1f, -1f })
            {
                float z = s * 1.15f;
                k.Tube(dark, P(0.6f, 1.4f, z), P(0.05f, 2.2f, z), 0.16f);
                k.Tube(chrome, P(0.15f, 2.05f, z), P(-0.15f, 2.4f, z), 0.1f);
                if (s > 0 && F("hoistLeak"))
                {
                    k.Tube(oil, P(0.33f, 1.82f, z + 0.13f), P(0.58f, 1.42f, z + 0.12f), 0.035f, 8);
                    k.Tube(oil, P(0.25f, 1.9f, z + 0.1f), P(0.4f, 1.65f, z + 0.15f), 0.025f, 8);
                    k.Sphere(oil, P(0.6f, 1.33f, z + 0.12f), Vector3.one * 0.035f);
                    // puddle
                    k.Cyl(oil, P(-0.2f, 0.012f, 1.3f), Vector3.up, 0.62f, 0.006f, 28);
                    k.Cyl(oil, P(0.25f, 0.012f, 1.55f), Vector3.up, 0.35f, 0.006f, 20);
                }
            }

            // wheels
            Wheel(k, P(FrontX, TyreR, -2.25f), -1, false, F("tyreCut"), false, rubber, rim, dark, steel, rust);
            Wheel(k, P(FrontX, TyreR, 2.25f), 1, false, false, F("missingNut"), rubber, rim, dark, steel, rust);
            Wheel(k, P(RearX, TyreR, -2.75f), -1, false, false, false, rubber, rim, dark, steel, rust);
            Wheel(k, P(RearX, TyreR, -1.75f), -1, true, false, false, rubber, rim, dark, steel, rust);
            Wheel(k, P(RearX, TyreR, 1.75f), 1, true, false, false, rubber, rim, dark, steel, rust);
            Wheel(k, P(RearX, TyreR, 2.75f), 1, false, false, false, rubber, rim, dark, steel, rust);
            if (F("rockInDuals")) k.Rock(rock, P(RearX + 0.55f, 0.95f, 2.25f), 0.3f, 3);

            var go = k.Build("Haul truck 214", true, false);
            // one box collider so the trainee can't walk through it
            var col = go.AddComponent<BoxCollider>();
            col.center = new Vector3(-0.2f, 2.6f, 0); col.size = new Vector3(11f, 5.2f, 6.2f);
            return go;
        }

        static readonly Vector2[] TyreProfile =
        {
            new Vector2(0.78f, -0.4f), new Vector2(0.95f, -0.46f), new Vector2(1.15f, -0.47f), new Vector2(1.27f, -0.43f), new Vector2(1.33f, -0.32f), new Vector2(1.35f, -0.12f),
            new Vector2(1.35f, 0.12f), new Vector2(1.33f, 0.32f), new Vector2(1.27f, 0.43f), new Vector2(1.15f, 0.47f), new Vector2(0.95f, 0.46f), new Vector2(0.78f, 0.4f),
        };
        static Mesh _tyre;

        // outward: +1 = truck right, -1 = truck left (in the P() convention)
        static void Wheel(Kit k, Vector3 c, float outward, bool inner, bool cut, bool missingNut, Material rubber, Material rim, Material dark, Material steel, Material rust)
        {
            if (!_tyre) _tyre = Shapes.Lathe(TyreProfile, 72);
            var axis = P(0, 0, 1) * outward; // points away from the truck
            var axisRot = Quaternion.FromToRotation(Vector3.up, axis);
            k.Mesh(rubber, _tyre, c, axisRot, Vector3.one);
            // tread lugs in a chevron
            const int N = 34;
            for (int i = 0; i < N; i++)
                foreach (var half in new[] { -1f, 1f })
                {
                    float a = (i + (half > 0 ? 0.5f : 0)) / N * Mathf.PI * 2f;
                    var radial = axisRot * new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a));
                    var pos = c + radial * 1.36f + axis * (half * 0.2f);
                    var tangent = Vector3.Cross(axis, radial).normalized;
                    var rot = Quaternion.LookRotation(tangent, radial) * Quaternion.AngleAxis(half * 20f, Vector3.up);
                    k.Box(rubber, pos, new Vector3(0.36f, 0.09f, 0.2f), rot);
                }
            k.Cyl(rim, c, axis, 0.8f, 0.82f, 40, true);
            if (inner) return;
            var face = c + axis * 0.42f;
            k.Cyl(rim, face, axis, 0.78f, 0.04f, 40);
            k.Cyl(dark, face + axis * 0.06f, axis, 0.4f, 0.12f, 32);
            var up = Vector3.up;
            var side = Vector3.Cross(axis, up).normalized;
            for (int i = 0; i < 20; i++)
            {
                if (missingNut && (i == 3 || i == 4)) continue;
                float a = i / 20f * Mathf.PI * 2f;
                k.Cyl(steel, face + axis * 0.05f + (side * Mathf.Cos(a) + up * Mathf.Sin(a)) * 0.55f, axis, 0.035f, 0.07f, 6);
            }
            if (missingNut)
            {
                var spot = face + axis * 0.025f + (side * Mathf.Cos(0.7f) + up * Mathf.Sin(0.7f)) * 0.55f;
                k.Box(rust, spot + Vector3.down * 0.16f, new Vector3(0.07f, 0.32f, 0.006f), Quaternion.LookRotation(axis));
            }
            if (cut)
            {
                // gash in the outer sidewall, dark slit with a grey lip
                var p = c + axis * 0.47f + Vector3.right * 0.4f + up * 1.02f;
                var r = Quaternion.LookRotation(axis) * Quaternion.Euler(0, 0, 35);
                k.Sphere(Mats.Lit("gash", Pal("#030303"), null, 0, 0.05f), p, new Vector3(0.16f, 0.03f, 0.032f), r);
                k.Sphere(Mats.Lit("gashLip", Pal("#4a4744"), null, 0, 0.1f), p - axis * 0.01f, new Vector3(0.18f, 0.05f, 0.02f), r);
            }
        }

        static void HeadLight(Transform parent, Vector3 pos, float intensity)
        {
            var go = new GameObject("Headlight");
            go.transform.SetParent(parent, false);
            go.transform.localPosition = pos;
            go.transform.localRotation = Quaternion.LookRotation(new Vector3(1, -0.18f, 0));
            var l = go.AddComponent<Light>();
            l.type = LightType.Spot; l.spotAngle = 55; l.innerSpotAngle = 25; l.range = 30; l.intensity = intensity; l.color = Pal("#fff2d6");
            l.shadows = LightShadows.None;
        }

        static Color Pal(string h) => UI.Pal.Hex(h);
    }
}
